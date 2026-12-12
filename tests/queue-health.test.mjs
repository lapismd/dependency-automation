import assert from "node:assert/strict";
import test from "node:test";
import { queueHealth } from "../src/queue-health.mjs";
const source = "a".repeat(40),
  head = "b".repeat(40);
test("duplicate observations and aggregate jobs count one failed current-head candidate without failing main", () => {
  const pr = {
    number: 81,
    head: { sha: head },
    qualification: { state: "failed" },
    basedOnCurrentSource: true,
  };
  const attention = {
    code: "source-preparation",
    category: "source-preparation",
    detail: "Requires coordinated compatibility qualification",
    summary: "API cohort held",
  };
  const graph = {
    repositories: [
      {
        repository: "lapismd/lapis-plugin-notebook",
        sourceSha: source,
        evidence: { prs: [pr, structuredClone(pr)] },
      },
    ],
    waveAdmission: {
      nodes: [
        {
          repository: "lapismd/lapis-plugin-notebook",
          sourceSha: source,
          acceptance: { state: "qualified" },
          attention: [attention, structuredClone(attention)],
        },
      ],
    },
  };
  const before = structuredClone(graph),
    report = queueHealth(graph);
  assert.deepEqual(report.counts, {
    candidates: 1,
    failedCandidates: 1,
    blockedCauses: 1,
    failedMain: 0,
  });
  assert.equal(report.blockers[0].category, "migration-required");
  assert.deepEqual(graph, before);
});
test("stale source evidence cannot report current main green or project obsolete holds", () => {
  const graph = {
    repositories: [{ repository: "lapismd/lapis-server", sourceSha: source }],
    waveAdmission: {
      nodes: [
        {
          repository: "lapismd/lapis-server",
          sourceSha: head,
          acceptance: { state: "qualified" },
          attention: [{ code: "old" }],
        },
      ],
    },
  };
  const report = queueHealth(graph);
  assert.equal(report.main[0].state, "unknown");
  assert.equal(report.blockers.length, 0);
});
