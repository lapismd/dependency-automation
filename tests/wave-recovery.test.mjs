import test from "node:test";
import assert from "node:assert/strict";
import { emptyState, identity } from "../src/waves.mjs";
import { assessRecoveryReport } from "../src/wave-recovery.mjs";

const sha = "a".repeat(40),
  revision = "b".repeat(40),
  id = "c".repeat(64);
function fixture() {
  const state = emptyState();
  state.operations[id] = {
    id,
    repository: "lapismd/consumer",
    sourceSha: sha,
    status: "uncertain",
    runId: "123",
    targets: [
      {
        name: "@lapismd/core",
        target: "1.0.1",
        path: "package.json",
        type: "dependencies",
      },
    ],
  };
  const repo = {
    repository: "lapismd/consumer",
    visibility: "public",
    sourceSha: sha,
    manifests: [
      {
        path: "package.json",
        manifest: { dependencies: { "@lapismd/core": "^1.0.0" } },
      },
    ],
    lock: {
      importers: {
        ".": { dependencies: { "@lapismd/core": { version: "1.0.0" } } },
      },
    },
    evidence: {
      sha,
      expected: [1],
      runs: [
        {
          head_sha: sha,
          workflow_id: 1,
          event: "push",
          status: "completed",
          conclusion: "success",
          run_number: 1,
          run_attempt: 1,
        },
      ],
      checks: [],
      statuses: [],
      prs: [],
      orphanBranches: [],
      dependencyBranches: [],
    },
  };
  const graph = {
    repositories: [repo],
    edges: [
      {
        repository: repo.repository,
        path: "package.json",
        type: "dependencies",
        name: "@lapismd/core",
        range: "^1.0.0",
      },
    ],
  };
  const report = {
    reportId: "old",
    nodes: [
      {
        repository: repo.repository,
        sourceSha: sha,
        holds: [
          `previous admission ${id} has no observed PR; reconcile operation before retry`,
        ],
      },
    ],
  };
  const calls = [];
  const options = {
    fetcher: async (url, init) => {
      calls.push({ url, method: init.method ?? "GET" });
      return Response.json({
        id: 123,
        status: "completed",
        conclusion: "failure",
        path: ".github/workflows/reconcile.yml",
      });
    },
  };
  return { previous: { state, revision }, graph, repo, report, options, calls };
}
const assess = (f) =>
  assessRecoveryReport(f.report, f.previous, f.graph, f.options);

test("previews exact empty recovery without changing state, report or write authority", async () => {
  const f = fixture(),
    before = JSON.stringify([f.previous, f.report, f.graph]);
  const result = await assess(f),
    recovery = result.nodes[0].recovery;
  assert.equal(recovery.mode, "retry-empty");
  assert.equal(recovery.operationId, id);
  assert.equal(recovery.runId, "123");
  assert.equal(recovery.runConclusion, "failure");
  assert.equal(JSON.stringify([f.previous, f.report, f.graph]), before);
  assert.deepEqual(
    f.calls.map((call) => call.method),
    ["GET"],
  );
  const { reportId, ...body } = result;
  assert.equal(reportId, identity(body));
});

test("retained branches and incomplete evidence block recovery while retaining the originating run", async () => {
  for (const kind of ["dependencyBranches", "prs", "orphanBranches"]) {
    const f = fixture();
    f.repo.evidence[kind].push({ branch: "lapis-dependencies/repair" });
    const result = await assess(f);
    assert.equal(result.nodes[0].recovery.mode, "blocked");
    assert.match(result.nodes[0].recovery.reason, /branch|pull request/i);
    assert.equal(f.calls.length, 1);
  }
  const f = fixture();
  f.repo.evidence.incomplete = true;
  assert.equal((await assess(f)).nodes[0].recovery.mode, "unavailable");
  const duplicate = fixture();
  duplicate.repo.evidence.dependencyBranches.push({
    branch: "lapis-dependencies/repair",
  });
  duplicate.repo.evidence.orphanBranches.push({
    branch: "lapis-dependencies/repair",
  });
  assert.match(
    (await assess(duplicate)).nodes[0].recovery.reason,
    /^1 dependency branch/,
  );
});

test("a failed repository App mint retains configuration context without permanently blocking later repaired access", async () => {
  const f = fixture();
  f.options.fetcher = async (url) =>
    Response.json(
      url.includes("/jobs?")
        ? {
            total_count: 1,
            jobs: [
              {
                run_id: 123,
                name: "reconcile (lapismd/consumer, lapismd, consumer, 10.34.5)",
                conclusion: "failure",
                steps: [
                  {
                    name: "Run actions/create-github-app-token@pinned",
                    conclusion: "failure",
                  },
                ],
              },
            ],
          }
        : {
            id: 123,
            run_attempt: 1,
            status: "completed",
            conclusion: "failure",
            path: ".github/workflows/reconcile.yml",
          },
    );
  const r = (await assess(f)).nodes[0].recovery;
  assert.equal(r.mode, "retry-empty");
  assert.equal(r.failureKind, "app-access");
  assert.match(r.reason, /does not prove writer access/);
});

test("missing or foreign operation references cannot create recovery coordinates", async () => {
  for (const mutate of [
    (f) => delete f.previous.state.operations[id],
    (f) => {
      f.previous.state.operations[id].repository = "lapismd/other";
    },
    (f) => {
      f.repo.visibility = "private";
    },
    (f) => {
      f.report.nodes[0].sourceSha = "f".repeat(40);
    },
  ]) {
    const f = fixture();
    mutate(f);
    assert.equal((await assess(f)).nodes[0].recovery, undefined);
    assert.equal(f.calls.length, 0);
  }
});

test("unknown run, incomplete origin and transport failures never offer a retry", async () => {
  const f = fixture();
  delete f.previous.state.operations[id].runId;
  assert.equal((await assess(f)).nodes[0].recovery.mode, "unavailable");
  for (const run of [
    { id: 124, status: "completed" },
    { id: 123, status: "in_progress" },
    { id: 123, status: "completed", path: "other.yml" },
  ]) {
    const f = fixture();
    f.options.fetcher = async () => Response.json(run);
    assert.equal((await assess(f)).nodes[0].recovery.mode, "blocked");
  }
  const fail = fixture();
  fail.options.fetcher = async () => {
    throw Error("secret transport details");
  };
  const result = await assess(fail);
  assert.equal(result.nodes[0].recovery.mode, "unavailable");
  assert.doesNotMatch(JSON.stringify(result), /secret transport details/);
});

test("qualified advanced source with a strict absorbed subset previews reconciliation", async () => {
  const f = fixture();
  f.previous.state.operations[id].targets.push({
    name: "@lapismd/removed",
    target: "1.0.1",
    path: "package.json",
    type: "dependencies",
  });
  f.repo.sourceSha = "d".repeat(40);
  f.report.nodes[0].sourceSha = f.repo.sourceSha;
  f.repo.evidence.sha = f.repo.sourceSha;
  f.repo.evidence.runs[0].head_sha = f.repo.sourceSha;
  assert.equal((await assess(f)).nodes[0].recovery.mode, "reconcile-partial");
  f.repo.evidence.runs[0].conclusion = "failure";
  assert.equal((await assess(f)).nodes[0].recovery.mode, "blocked");
});
