import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import YAML from "yaml";
import {
  parseAdmissionPolicy,
  operatorAdmissionHold,
  sourceReadiness,
  admissionPolicyUrl,
} from "../src/admission-policy.mjs";
import {
  loadAdmissionPolicy,
  validateCurrentAdmission,
  reportAdmission,
} from "../src/admission-policy-transport.mjs";
import { planWaves, emptyState } from "../src/waves.mjs";
import { repositoryConfig } from "../src/renovate.mjs";
import { admissionLease } from "../src/admission-policy-lease.mjs";

const now = Date.parse("2026-12-05T15:00:00Z");
const policy = () => ({
  enabled: true,
  packageMode: "all",
  packages: [],
  excludedPackages: [],
  autoMerge: true,
  reason: "",
});
function envelope(overrides = {}, defaults = policy(), revision = 0) {
  const bound = {
    schemaVersion: 1,
    revision,
    document: { defaults, overrides },
  };
  return {
    ...bound,
    digest: createHash("sha256").update(JSON.stringify(bound)).digest("hex"),
    updatedAt: new Date(now).toISOString(),
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 300_000).toISOString(),
  };
}
const sha = "a".repeat(40);
const options = {
  phase: "pilot",
  writes: true,
  policyRevision: "b".repeat(40),
  botLogin: "dependency[bot]",
  botAuthor: "Bot <bot@example.com>",
  now: new Date(now).toISOString(),
};
function graph() {
  const repositories = ["foundation", "publisher"].map((name) => ({
    repository: `lapismd/${name}`,
    visibility: "public",
    sourceSha: sha,
    phase: "pilot",
    workspace: {},
    paths: ["package.json"],
    nonPortable: [],
    manifests: [
      {
        path: "package.json",
        manifest: {
          name: `@lapismd/${name}`,
          version: "1.0.0",
          dependencies:
            name === "publisher" ? { "@lapismd/foundation": "^1.0.0" } : {},
        },
      },
    ],
    lock: {
      importers: {
        ".": { dependencies: { "@lapismd/foundation": { version: "1.0.0" } } },
      },
    },
    evidence: {
      sha,
      expected: [1],
      runs: [
        {
          head_sha: sha,
          workflow_id: 1,
          run_number: 1,
          run_attempt: 1,
          event: "push",
          status: "completed",
          conclusion: "success",
        },
      ],
      checks: [],
      statuses: [],
      prs: [],
      orphanBranches: [],
    },
  }));
  return {
    repositories,
    packages: repositories.map((r) => ({
      ...r.manifests[0],
      name: r.manifests[0].manifest.name,
      repository: r.repository,
    })),
    edges: [
      {
        name: "@lapismd/foundation",
        range: "^1.0.0",
        type: "dependencies",
        repository: "lapismd/publisher",
        path: "package.json",
        consumer: "@lapismd/publisher",
      },
    ],
    available: {
      "@lapismd/foundation": ["1.0.0", "1.0.1"],
      "@lapismd/publisher": ["1.0.0"],
    },
    unpublished: [],
    cycles: [],
    registry: {
      "@lapismd/foundation": {
        "1.0.0": { integrity: "x" },
        "1.0.1": { integrity: "y" },
      },
      "@lapismd/publisher": { "1.0.0": { integrity: "z" } },
    },
  };
}
test("validates the exact schema, digest, package scope and fresh finite policy lease", () => {
  assert.equal(parseAdmissionPolicy(envelope(), { now }).revision, 0);
  for (const p of [
    { ...envelope(), revision: 1 },
    { ...envelope(), expiresAt: new Date(now - 1).toISOString() },
    {
      ...envelope(),
      issuedAt: new Date(now + 60_000).toISOString(),
      expiresAt: new Date(now + 360_000).toISOString(),
    },
    envelope({}, { ...policy(), packageMode: "selected" }),
    envelope({ "lapismd/../unsafe": policy() }),
    envelope({}, { ...policy(), excludedPackages: ["third-party"] }),
  ])
    assert.throws(() => parseAdmissionPolicy(p, { now }));
});
test("operator pauses and package exclusions block admission without deleting graph facts", () => {
  const g = graph();
  assert.ok(
    planWaves(g, emptyState(), options).admitted.includes("lapismd/publisher"),
  );
  g.admissionPolicy = envelope(
    {},
    { ...policy(), enabled: false, reason: "Source review" },
  );
  assert.ok(
    !planWaves(g, emptyState(), options).admitted.includes("lapismd/publisher"),
  );
  g.admissionPolicy = envelope(
    {},
    { ...policy(), excludedPackages: ["@lapismd/foundation"] },
  );
  const result = planWaves(g, emptyState(), options);
  const node = result.report.nodes.find(
    (n) => n.repository === "lapismd/publisher",
  );
  assert.equal(node.admittedUpdates.length, 0);
  assert.match(node.holds.join(" "), /operator admission policy/);
  assert.equal(g.edges.length, 1);
  g.admissionPolicy = { unavailable: true };
  assert.match(operatorAdmissionHold(g, "lapismd/publisher"), /unavailable/);
});
test("inherits defaults, binds operation identity and disables native protected auto-merge", () => {
  const g = graph();
  g.admissionPolicy = envelope({}, { ...policy(), autoMerge: false });
  const first = planWaves(g, emptyState(), options);
  g.waveAdmission = first.report;
  const repo = g.repositories[1];
  const native = repositoryConfig(repo, g, process.cwd());
  assert.equal(native.automerge, false);
  assert.equal(native.packageRules.at(-1).automerge, false);
  const id = first.report.nodes.find(
    (n) => n.repository === repo.repository,
  ).operationId;
  g.admissionPolicy = envelope({ [repo.repository]: policy() }, policy(), 1);
  const next = planWaves(g, emptyState(), options);
  assert.notEqual(
    next.report.nodes.find((n) => n.repository === repo.repository).operationId,
    id,
  );
  repo.canonicalIntake = {
    policy: { schemaVersion: 1, dependency: "@lapismd/spec-validator" },
  };
  assert.deepEqual(sourceReadiness(g)[1].supportedPackages, []);
});
test("uses a dedicated Actions identity, rejects policy changes and reports bounded readiness", async () => {
  const p = envelope();
  const env = {
    LAPIS_AUTOMATION_POLICY_URL: admissionPolicyUrl,
    ACTIONS_ID_TOKEN_REQUEST_URL:
      "https://pipelines.actions.githubusercontent.com/fixture/idtoken",
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: "fixture-actions-token",
    GITHUB_REPOSITORY: "lapismd/dependency-automation",
    GITHUB_REF: "refs/heads/main",
    GH_TOKEN: "must-not-leave-github-api",
  };
  const jwt = `a.${Buffer.from(JSON.stringify({ exp: (now + 300_000) / 1000 })).toString("base64url")}.c`;
  let current = p,
    observed;
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url: String(url), headers: init.headers });
    assert.ok(!JSON.stringify(init.headers).includes(env.GH_TOKEN));
    if (String(url).startsWith(env.ACTIONS_ID_TOKEN_REQUEST_URL))
      return Response.json({ value: jwt });
    assert.equal(init.headers.authorization, `Bearer ${jwt}`);
    if (String(url).endsWith("/applied")) {
      observed = JSON.parse(init.body);
      return Response.json({ recorded: true });
    }
    assert.equal(String(url), admissionPolicyUrl);
    return Response.json(current);
  };
  const context = { env, fetcher, now: () => now };
  const stored = await loadAdmissionPolicy(context);
  const g = graph();
  g.admissionPolicy = stored;
  await validateCurrentAdmission(g, "lapismd/publisher", context);
  await reportAdmission(g, context);
  assert.equal(observed.revision, 0);
  assert.equal(observed.repositories.length, 2);
  current = envelope({}, { ...policy(), enabled: false, reason: "Paused" }, 1);
  await assert.rejects(
    validateCurrentAdmission(g, "lapismd/publisher", context),
    /changed/,
  );
  await assert.rejects(
    loadAdmissionPolicy({
      ...context,
      env: {
        ...env,
        LAPIS_AUTOMATION_POLICY_URL: "https://untrusted.example/",
      },
    }),
    /endpoint/,
  );
  assert.equal(
    calls.filter((c) => c.url.includes("pipelines.actions")).length,
    1,
  );
});
test("workflow validates the database policy before App minting and reports only after state publication", async () => {
  const workflow = YAML.parse(
    await readFile(
      new URL("../.github/workflows/reconcile.yml", import.meta.url),
      "utf8",
    ),
  );
  const steps = workflow.jobs.reconcile.steps;
  assert.ok(
    steps.findIndex(
      (s) => s.run === "node scripts/validate-admission-policy.mjs",
    ) <
      steps.findIndex((s) =>
        s.uses?.startsWith("actions/create-github-app-token@"),
      ),
  );
  const state = workflow.jobs["wave-state"].steps;
  assert.equal(workflow.env.LAPIS_AUTOMATION_POLICY_URL, admissionPolicyUrl);
  assert.ok(
    state.findIndex(
      (s) => s.run === "node scripts/validate-admission-policy.mjs",
    ) < state.findIndex((s) => s.run === "node scripts/wave-state.mjs"),
  );
  assert.ok(
    state.findIndex((s) => s.run === "node scripts/report-admission.mjs") >
      state.findIndex((s) => s.run === "node scripts/wave-state.mjs"),
  );
  for (const job of ["inventory", "wave-state", "reconcile"])
    assert.equal(workflow.jobs[job].permissions["id-token"], "write");
});

test("revokes an active lease on changed policy or outage; close stops future checks", async () => {
  for (const outage of [false, true]) {
    const g = graph();
    g.admissionPolicy = envelope();
    const env = {
      LAPIS_AUTOMATION_POLICY_URL: admissionPolicyUrl,
      ACTIONS_ID_TOKEN_REQUEST_URL: `https://pipelines.actions.githubusercontent.com/lease-${outage}`,
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: "fixture",
      GITHUB_REPOSITORY: "lapismd/dependency-automation",
      GITHUB_REF: "refs/heads/main",
    };
    let revoked,
      reads = 0;
    const jwt = `a.${Buffer.from(JSON.stringify({ exp: (now + 300_000) / 1000 })).toString("base64url")}.c`;
    const fetcher = async (url) => {
      if (String(url).startsWith(env.ACTIONS_ID_TOKEN_REQUEST_URL))
        return Response.json({ value: jwt });
      reads++;
      if (reads > 1 && outage)
        return new Response("unavailable", { status: 503 });
      return Response.json(reads > 1 ? envelope({}, policy(), 1) : envelope());
    };
    const stopped = new Promise((resolve) => {
      revoked = resolve;
    });
    const close = await admissionLease(g, "lapismd/publisher", revoked, {
      env,
      fetcher,
      now: () => now,
      interval: 5,
    });
    const error = await stopped;
    assert.match(error.message, outage ? /unavailable/ : /changed/);
    close();
    assert.equal(reads, 2);
  }
});

test("configured policy cannot be bypassed by a missing plan or non-wave config", async () => {
  const g = graph();
  await assert.rejects(
    validateCurrentAdmission(g, null, {
      env: { LAPIS_AUTOMATION_POLICY_URL: admissionPolicyUrl },
    }),
    /not qualified/,
  );
  g.admissionPolicy = envelope(
    {},
    { ...policy(), excludedPackages: ["@lapismd/foundation"] },
  );
  const config = repositoryConfig(g.repositories[1], g, process.cwd());
  assert.equal(config.packageRules.at(-1).enabled, false);
  assert.deepEqual(config.packageRules.at(-1).matchPackageNames, [
    "@lapismd/foundation",
  ]);
  const script = await readFile(
    new URL("../scripts/inventory.mjs", import.meta.url),
    "utf8",
  );
  assert.ok(
    script.indexOf("result.admissionPolicy = await loadAdmissionPolicy()") <
      script.indexOf("if (waveMode) {"),
  );
});

test("readiness excludes packages owned by the consumer without erasing graph edges", () => {
  const g = graph();
  g.edges.push({ ...g.edges[0], name: "@lapismd/publisher" });
  g.repositories[1].canonicalIntake = {
    policy: {
      schemaVersion: 2,
      dependencies: ["@lapismd/publisher", "@lapismd/foundation"],
      manifests: ["package.json"],
    },
  };
  assert.deepEqual(sourceReadiness(g)[1].packages, ["@lapismd/foundation"]);
  assert.deepEqual(sourceReadiness(g)[1].supportedPackages, [
    "@lapismd/foundation",
  ]);
  assert.equal(g.edges.length, 2);
});

test("applied readiness uses actual projected qualification and retains the global audit hold", () => {
  const g = graph();
  g.waveAdmission = planWaves(g, emptyState(), options).report;
  assert.equal(sourceReadiness(g)[1].qualification, "qualified");
  g.advisoryPreflight = { allowed: false, findings: [{ package: "fixture" }] };
  assert.match(
    sourceReadiness(g)[1].holds.join(" "),
    /coordinator dependency audit/i,
  );
});

test("source readiness never calls schema1 runtime or undeclared workspace importers supported", () => {
  const g = graph(),
    r = g.repositories[1];
  r.canonicalIntake = {
    policy: { schemaVersion: 1, dependency: "@lapismd/foundation" },
  };
  assert.deepEqual(sourceReadiness(g)[1].supportedPackages, []);
  r.canonicalIntake.policy = {
    schemaVersion: 2,
    dependencies: ["@lapismd/foundation"],
    manifests: ["package.json"],
  };
  assert.deepEqual(sourceReadiness(g)[1].supportedPackages, [
    "@lapismd/foundation",
  ]);
  g.edges.push({ ...g.edges[0], path: "packages/other/package.json" });
  assert.deepEqual(sourceReadiness(g)[1].supportedPackages, []);
});
