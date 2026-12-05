import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import test from "node:test";
import YAML from "yaml";
import { intakeHash } from "../src/canonical-intake.mjs";
import { dependencies } from "../src/policy.mjs";
import { emptyState, planWaves } from "../src/waves.mjs";
import { retainedPullEvidence } from "../src/wave-evidence.mjs";
import { options } from "./channel-fixtures.mjs";

function fixture() {
  const f = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL(
          "./fixtures/terminal33-workspace-candidate.json.gz",
          import.meta.url,
        ),
      ),
    ),
  );
  const policy = JSON.parse(f.policyBytes);
  const repo = {
    repository: f.repository,
    visibility: "public",
    phase: "pilot",
    sourceSha: f.sourceSha,
    workspace: YAML.parse(f.before["pnpm-workspace.yaml"]),
    lock: YAML.parse(f.before["pnpm-lock.yaml"]),
    manifests: policy.manifests.map((path) => ({
      path,
      manifest: JSON.parse(f.before[path]),
    })),
    canonicalIntake: {
      policy,
      policyBytes: f.policyBytes,
      sha256: intakeHash(f.policyBytes),
    },
    nonPortable: [],
    missingChangesets: false,
    paths: [".changeset/config.json"],
  };
  repo.evidence = {
    sha: f.sourceSha,
    expected: [1],
    runs: [
      {
        head_sha: f.sourceSha,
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
  };
  const candidate = {
    ...structuredClone(repo),
    sourceSha: f.candidateSha,
    manifests: policy.manifests.map((path) => ({
      path,
      manifest: JSON.parse(f.after[path]),
    })),
  };
  repo.evidence.prs = [
    retainedPullEvidence({
      number: 33,
      user: { login: options.botLogin },
      head: {
        ref: "lapis-dependencies/lapis-first-party",
        sha: f.candidateSha,
      },
      commits: [
        {
          author: { login: options.botLogin },
          commit: { author: { name: "Bot", email: "bot@example.com" } },
        },
      ],
      qualification: { state: "failed", reason: "current CI failure" },
      basedOnCurrentSource: true,
      changedPaths: ["package.json"],
      candidate,
    }),
  ];
  const integrity =
    "sha512-Tkg2+WSw5frQ5cmSdcdbRBGjftkZZNWAr8pfKgTriKQM0zm+SKJ0GoU4lsKpcDGgfo7xSIfVfsqPc+iQEv3LJQ==";
  const graph = {
    coverage: [],
    repositories: [repo],
    packages: [],
    edges: repo.manifests.flatMap((m) =>
      dependencies(m.manifest, repo.workspace).map((e) => ({
        ...e,
        repository: repo.repository,
        path: m.path,
        consumer: m.manifest.name,
      })),
    ),
    cycles: [],
    available: {
      "@lapismd/design-core": ["0.13.9"],
      "@lapismd/spec-validator": ["0.2.1"],
    },
    unpublished: [],
    registry: {
      "@lapismd/design-core": { "0.13.9": { integrity } },
      "@lapismd/spec-validator": {
        "0.2.1": {
          integrity:
            repo.lock.packages["@lapismd/spec-validator@0.2.1"].resolution
              .integrity,
        },
      },
    },
  };
  const previous = emptyState();
  previous.operations["c".repeat(64)] = {
    id: "c".repeat(64),
    repository: repo.repository,
    sourceSha: repo.sourceSha,
    policyRevision: options.policyRevision,
    targets: [
      {
        path: "package.json",
        type: "devDependencies",
        name: "@lapismd/design-core",
        target: "0.13.9",
      },
    ],
    status: "admitted",
    runId: "122",
  };
  return {
    graph,
    previous,
    repo,
    pr: repo.evidence.prs[0],
    writer: { ...options, writes: true, runId: "123" },
  };
}
test("actual Terminal33 manifest-only failed preparation is observed for guarded regeneration", () => {
  const f = fixture(),
    r = planWaves(f.graph, f.previous, f.writer),
    n = r.report.nodes[0];
  assert.equal(n.status, "admitted", JSON.stringify(n.holds));
  assert(!n.holds.some((h) => h.includes("no observed PR")));
});
for (const [label, mutate] of [
  ["manual commit", (f) => (f.pr.commits[0].author.login = "human")],
  ["unknown changed paths", (f) => delete f.pr.changedPaths],
  [
    "extra changed path",
    (f) => (f.pr.changedPaths = ["package.json", "scripts/extra.mjs"]),
  ],
  ["active candidate checks", (f) => (f.pr.qualification.state = "waiting")],
  ["old source base", (f) => (f.pr.basedOnCurrentSource = false)],
  [
    "changed scripts",
    (f) => (f.pr.candidate.manifests[0].manifest.scripts.test = "echo bypass"),
  ],
  [
    "changed lock",
    (f) => (f.pr.candidate.lock.settings.injectWorkspacePackages = true),
  ],
])
  test(`partial preparation observation rejects ${label}`, () => {
    const f = fixture();
    mutate(f);
    const r = planWaves(f.graph, f.previous, f.writer);
    assert.notEqual(r.report.nodes[0].status, "admitted");
  });
