import { requestJson } from "./github.mjs";
import { writerFailure } from "./wave-writer-failure.mjs";
import { qualification, qualifyRecoverySource } from "./wave-evidence.mjs";
import {
  identity,
  recoverEmptyOperation,
  reconcilePartiallyAcceptedOperation,
} from "./waves.mjs";

const origin =
  /^previous admission ([a-f0-9]{64}) has no observed PR; reconcile operation before retry$/;

/** Exercise the actual guards on a clone; never publish a recovery decision. */
async function assessment(operation, previous, graph, repo, options) {
  const result = {
    operationId: operation.id,
    sourceSha: operation.sourceSha,
    ...(/^\d+$/.test(operation.runId ?? "") ? { runId: operation.runId } : {}),
    mode: "blocked",
    reason: "",
  };
  const done = (mode, reason) => ({ ...result, mode, reason });
  if (!result.runId || !previous.revision)
    return done(
      "unavailable",
      "The originating run or current state revision is unknown. Recollect coordinator evidence before recovery.",
    );
  const evidence = repo.evidence;
  if (
    repo.collectionFailure ||
    !evidence ||
    evidence.incomplete ||
    !["dependencyBranches", "prs", "orphanBranches"].every((key) =>
      Array.isArray(evidence[key]),
    )
  )
    return done(
      "unavailable",
      "Current dependency branch and pull request evidence is incomplete. Recollect it before recovery.",
    );
  const branches = new Set(
    [...evidence.dependencyBranches, ...evidence.orphanBranches].map(
      (branch) => branch.branch,
    ),
  ).size;
  const branchReason =
    branches || evidence.prs.length
      ? `${branches} dependency branch(es) and ${evidence.prs.length} dependency pull request(s) remain. Review and merge or retire that work before an empty-attempt retry; automation must preserve existing commits.`
      : "";
  let run;
  try {
    run = await requestJson(
      `https://api.github.com/repos/lapismd/dependency-automation/actions/runs/${result.runId}`,
      options,
    );
  } catch {
    return done(
      branchReason ? "blocked" : "unavailable",
      branchReason ||
        "The originating coordinator run could not be read. Recollect evidence; do not replay an unknown attempt.",
    );
  }
  if (
    String(run?.id) !== result.runId ||
    run.status !== "completed" ||
    run.path !== ".github/workflows/reconcile.yml"
  )
    return done(
      "blocked",
      "The exact originating reconciliation run must be completed before recovery.",
    );
  if (
    [
      "success",
      "failure",
      "cancelled",
      "timed_out",
      "skipped",
      "action_required",
      "neutral",
      "stale",
      "startup_failure",
    ].includes(run.conclusion)
  )
    result.runConclusion = run.conclusion;
  try {
    const kind = await writerFailure(operation, run, options);
    if (kind) result.failureKind = kind;
  } catch {
    /* Incomplete diagnostic metadata never grants recovery authority. */
  }
  if (branchReason) return done("blocked", branchReason);
  if (qualification(evidence, repo.sourceSha).state !== "qualified")
    return done(
      "blocked",
      "Current source checks are not qualified. Resolve the failing or incomplete checks before recovery.",
    );
  const request = {
    operationId: operation.id,
    expectedRevision: previous.revision,
    revision: previous.revision,
    completedRun: run,
  };
  if (repo.sourceSha !== operation.sourceSha) {
    try {
      reconcilePartiallyAcceptedOperation(previous.state, graph, request);
      return done(
        "reconcile-partial",
        "Current qualified main contains a strict subset of the original targets. Record that observed partition, then let normal planning assess the remaining updates.",
      );
    } catch {
      // A changed source is not necessarily a partial acceptance.
    }
    try {
      request.expectedSourceSha = repo.sourceSha;
      request.sourceProof = await qualifyRecoverySource(operation, repo, {
        ...options,
        expectedSourceSha: repo.sourceSha,
      });
    } catch {
      return done(
        "blocked",
        "Source has advanced and the original dependency target surface cannot be proven unchanged. Review the originating operation and current dependency changes before retrying.",
      );
    }
  }
  try {
    recoverEmptyOperation(previous.state, graph, request);
    return done(
      "retry-empty",
      "The original run is complete, branch/PR evidence is empty and the original target surface is safe to retry. Inspect the originating failure and repair its cause before submitting. The workflow rechecks the exact state and all normal writer gates; this assessment does not prove writer access or successful execution.",
    );
  } catch {
    return done(
      "blocked",
      "The exact original operation does not satisfy guarded empty recovery. Review its source, status and targets before retrying.",
    );
  }
}

/** Add bounded public advice without changing candidate state or writer admission. */
export async function assessRecoveryReport(
  report,
  previous,
  graph,
  options = {},
) {
  const nodes = [];
  for (const node of report.nodes) {
    const id = node.holds.map((hold) => origin.exec(hold)?.[1]).find(Boolean);
    const operation = previous.state.operations[id];
    const repo = graph.repositories.find(
      (r) => r.repository === node.repository,
    );
    if (
      !operation ||
      operation.repository !== node.repository ||
      !repo ||
      repo.visibility !== "public" ||
      repo.sourceSha !== node.sourceSha
    ) {
      nodes.push(node);
      continue;
    }
    nodes.push({
      ...node,
      recovery: await assessment(operation, previous, graph, repo, options),
    });
  }
  const { reportId: _, ...body } = { ...report, nodes };
  return { ...body, reportId: identity(body) };
}
