import { queueHealth } from "../src/queue-health.mjs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import {
  inventory,
  loadAllowlist,
  loadPolicy,
  requestJson,
} from "../src/github.mjs";
import {
  observeRepository,
  qualifyRecoverySource,
} from "../src/wave-evidence.mjs";
import {
  planWaves,
  recoverEmptyOperation,
  reconcilePartiallyAcceptedOperation,
} from "../src/waves.mjs";
import { readWaveState } from "../src/wave-state.mjs";
import { assessRecoveryReport } from "../src/wave-recovery.mjs";
import { execFileSync } from "node:child_process";
import { validateNotification, validateCompletion } from "../src/policy.mjs";
import { assessTooling, loadToolingPolicy } from "../src/tooling.mjs";
import { auditPreflight } from "../src/audit-preflight.mjs";
import { scopedContextSummary } from "../src/pr-messages.mjs";
import { loadAdmissionPolicy } from "../src/admission-policy-transport.mjs";
import { operatorAdmissionHold } from "../src/admission-policy.mjs";

const entries = await loadAllowlist();
let hint;
if (process.env.GITHUB_EVENT_NAME === "repository_dispatch") {
  const event = JSON.parse(
    await readFile(process.env.GITHUB_EVENT_PATH, "utf8"),
  );
  if (event.action === "lapis-npm-published-v1")
    hint = {
      action: event.action,
      ...validateNotification(event.client_payload, entries),
    };
  else if (event.action === "lapis-dependency-completed-v1")
    hint = {
      action: event.action,
      ...validateCompletion(event.client_payload, entries),
    };
  else throw Error("Unsupported notification event");
}
if (hint?.action === "lapis-dependency-completed-v1") {
  const { loadCompletionPolicy, settleCompletion } =
    await import("../src/completion.mjs");
  await settleCompletion(hint, await loadCompletionPolicy(entries), {
    token: process.env.GH_TOKEN,
  });
}
const waveMode = process.env.LAPIS_WAVES_ENABLED === "true";
// Run before planning: denied audit evidence must not consume writable operations.
const advisoryPreflight = await auditPreflight();
const writesRequested = process.env.LAPIS_WRITE_ENABLED === "true";
let qualifiedWrites = writesRequested && advisoryPreflight.allowed;
const publicationSnapshot = waveMode
  ? await readWaveState({ token: process.env.GH_TOKEN })
  : null;
const publicationVersions = {};
for (const release of Object.values(publicationSnapshot?.state.releases ?? {}))
  if (release.status === "waiting" && release.baseline)
    (publicationVersions[release.name] ??= []).push(release.baseline);
const result = await inventory(entries, {
  publicationVersions,
  publicOnly: true,
  publicSourceFiles: true,
  waveEvidence: waveMode,
  toolingEvidence: true,
  excludedPackages: (await loadPolicy()).excludedPackages,
  token: process.env.GH_TOKEN,
  progress: (repository) => console.log(`Inspecting ${repository}`),
});
const toolingPolicy = await loadToolingPolicy();
for (const repo of result.repositories)
  repo.tooling = assessTooling(repo, toolingPolicy);
try {
  result.admissionPolicy = await loadAdmissionPolicy();
} catch {
  result.admissionPolicy = { unavailable: true };
  qualifiedWrites = false;
}
if (hint) {
  const { verifyHint } = await import("../src/wave-evidence.mjs");
  result.hint = await verifyHint(hint, entries, {
    token: process.env.GH_TOKEN,
  });
}
await mkdir("reports", { recursive: true });
result.advisoryPreflight = advisoryPreflight;
await writeFile(
  "reports/advisory-preflight.json",
  JSON.stringify(advisoryPreflight, null, 2) + "\n",
);
await writeFile(
  "reports/inventory.json",
  JSON.stringify(result, null, 2) + "\n",
);
const phase = process.env.LAPIS_ROLLOUT_PHASE === "full" ? "full" : "pilot";
let waves;
if (waveMode) {
  const options = {
    token: process.env.GH_TOKEN,
    botLogin: process.env.LAPIS_BOT_LOGIN,
    botAuthor: process.env.LAPIS_BOT_GIT_AUTHOR,
  };
  for (const repo of result.repositories)
    repo.evidence = await observeRepository(repo, options);
  const previous = await readWaveState(options);
  const recoverOperation = process.env.LAPIS_WAVE_RECOVER_OPERATION,
    reconcileOperation = process.env.LAPIS_WAVE_RECONCILE_OPERATION;
  if (recoverOperation && reconcileOperation)
    throw Error("Recovery and operation reconciliation are mutually exclusive");
  if (recoverOperation || reconcileOperation) {
    if (process.env.GITHUB_EVENT_NAME !== "workflow_dispatch")
      throw Error("Operation recovery and reconciliation are manual-only");
    const operationId = recoverOperation || reconcileOperation;
    const operation = previous.state.operations[operationId];
    if (!operation?.runId || !/^\d+$/.test(operation.runId))
      throw Error("Originating reconcile run is unknown");
    const completedRun = await requestJson(
      `https://api.github.com/repos/lapismd/dependency-automation/actions/runs/${operation.runId}`,
      options,
    );
    if (recoverOperation) {
      const repo = result.repositories.find(
        (r) => r.repository === operation.repository,
      );
      const expectedSourceSha = process.env.LAPIS_WAVE_RECOVER_SOURCE;
      const sourceProof =
        repo?.sourceSha !== operation.sourceSha
          ? await qualifyRecoverySource(operation, repo, {
              ...options,
              expectedSourceSha,
            })
          : undefined;
      previous.state = recoverEmptyOperation(previous.state, result, {
        operationId,
        expectedRevision: process.env.LAPIS_WAVE_EXPECTED_STATE,
        revision: previous.revision,
        completedRun,
        expectedSourceSha,
        sourceProof,
      });
    } else
      previous.state = reconcilePartiallyAcceptedOperation(
        previous.state,
        result,
        {
          operationId,
          expectedRevision: process.env.LAPIS_WAVE_EXPECTED_STATE,
          revision: previous.revision,
          completedRun,
        },
      );
  }
  waves = planWaves(result, previous.state, {
    ...options,
    phase,
    writes: qualifiedWrites,
    runId: process.env.GITHUB_RUN_ID,
    policyRevision:
      process.env.GITHUB_SHA ??
      execFileSync("jj", ["log", "-r", "@", "--no-graph", "-T", "commit_id"], {
        encoding: "utf8",
      }).trim(),
  });
  waves.report = await assessRecoveryReport(
    waves.report,
    previous,
    result,
    options,
  );
  await writeFile(
    "reports/wave-state-before.json",
    JSON.stringify(previous, null, 2) + "\n",
  );
  await writeFile(
    "reports/wave-state-candidate.json",
    JSON.stringify(
      { expectedRevision: previous.revision, state: waves.state },
      null,
      2,
    ) + "\n",
  );
  await writeFile(
    "reports/waves.json",
    JSON.stringify(waves.report, null, 2) + "\n",
  );
  // Include exact admitted candidates in the inventory consumed by config generation.
  result.waveAdmission = waves.report;
  await writeFile(
    "reports/inventory.json",
    JSON.stringify(result, null, 2) + "\n",
  );
}
// Presentation only; never feeds admission or writes.
await writeFile(
  "reports/queue-health.json",
  JSON.stringify(queueHealth(result), null, 2) + "\n",
);
const targets = result.repositories
  .filter(
    (r) =>
      (!waveMode || waves.admitted.includes(r.repository)) &&
      (!writesRequested || qualifiedWrites) &&
      !r.nonPortable.length &&
      !r.missingChangesets &&
      !r.holdReason &&
      !operatorAdmissionHold(result, r.repository) &&
      (phase === "full" || r.phase === "pilot"),
  )
  .map((r) => ({
    repository: r.repository,
    owner: r.repository.split("/")[0],
    name: r.repository.split("/")[1],
    pnpm: r.packageManager?.replace("pnpm@", "").split("+")[0] ?? "10.34.5",
  }));
if (targets.some((r) => !/^\d+\.\d+\.\d+$/.test(r.pnpm)))
  throw new Error("Consumers must pin an exact pnpm version");
if (process.env.GITHUB_OUTPUT)
  await appendFile(
    process.env.GITHUB_OUTPUT,
    `matrix=${JSON.stringify({ include: targets })}\ncount=${targets.length}\n`,
  );
const blocked = result.repositories
  .filter((r) => r.nonPortable.length || r.missingChangesets || r.holdReason)
  .map(
    (r) =>
      `${r.repository}: ${[...r.nonPortable, ...(r.holdReason ? [r.holdReason] : []), ...(r.missingChangesets ? ["Changesets onboarding must land before dependency writes"] : [])].join(", ")}`,
  )
  .join("\n\n");
const summary = `# First-party npm inventory\n\n${result.repositories.length} repositories; ${result.packages.length} public package owners; ${result.edges.length} consumer edges.\n\nRollout: ${phase}. Writes: ${process.env.LAPIS_WRITE_ENABLED === "true" ? "enabled" : "disabled (dry-run)"}.\n\nRuntime cycles: ${result.cycles.length}. Unpublished references: ${result.unpublished.join(", ") || "none"}.\n\nConsumers waiting for portable registry dependencies:\n\n${blocked || "None"}\n\nCoverage holds: ${result.coverage?.length ?? 0}. Wave mode: ${waveMode ? "enabled" : "disabled"}.\n${waves ? waves.report.nodes.map((n) => `${n.repository}: ${n.status}; ${[...n.holds, ...n.waits.map((w) => w.reason)].join(", ")}${n.scopedAdmission ? `; ${scopedContextSummary(n)}` : ""}`).join("\n") : ""}\n`;
await writeFile("reports/inventory.md", summary);
if (process.env.GITHUB_STEP_SUMMARY)
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
console.log(summary);
const admissionSummary = `\nCoordinator audit write admission: ${advisoryPreflight.allowed ? "qualified" : "held"}; ${advisoryPreflight.findings?.length ?? "unavailable"} exact finding paths. Requested writes: ${writesRequested}. Effective writable admission: ${qualifiedWrites}.\n`;
await appendFile("reports/inventory.md", admissionSummary);
if (process.env.GITHUB_STEP_SUMMARY)
  await appendFile(process.env.GITHUB_STEP_SUMMARY, admissionSummary);
console.log(admissionSummary);
