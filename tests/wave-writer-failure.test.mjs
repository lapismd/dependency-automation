import test from "node:test";
import assert from "node:assert/strict";
import { writerFailure } from "../src/wave-writer-failure.mjs";
const operation = { repository: "lapismd/consumer", runId: "123" };
const run = { conclusion: "failure", run_attempt: 2 };
const job = (name = "Reconcile published versions") => ({
  run_id: 123,
  name: "reconcile (lapismd/consumer, lapismd, consumer, 10.34.5)",
  conclusion: "failure",
  steps: [{ name, conclusion: "failure" }],
});
const options = (jobs, total = jobs.length) => ({
  fetcher: async (url) => {
    assert.match(url, /runs\/123\/attempts\/2\/jobs\?per_page=100$/);
    return Response.json({ jobs, total_count: total });
  },
});
test("projects only fixed diagnoses from the exact repository and completed run attempt", async () => {
  for (const [step, expected] of [
    ["Run actions/create-github-app-token@pinned", "app-access"],
    ["Require installation credentials before writes", "app-credentials"],
    ["Qualify coordinator audit before App minting", "coordinator-audit"],
    ["Revalidate wave source and repair ownership", "source-revalidation"],
    ["Reconcile published versions", "dependency-update"],
    ["arbitrary text containing private data", undefined],
  ])
    assert.equal(
      await writerFailure(operation, run, options([job(step)])),
      expected,
    );
});
test("does not invent causes from incomplete, ambiguous, foreign or nonfailed jobs", async () => {
  for (const jobs of [
    [],
    [job(), job()],
    [{ ...job(), run_id: 124 }],
    [{ ...job(), name: "reconcile (lapismd/other, lapismd, other, 10.34.5)" }],
    [{ ...job(), conclusion: "success" }],
    [{ ...job(), steps: [...job().steps, ...job().steps] }],
  ])
    assert.equal(await writerFailure(operation, run, options(jobs)), undefined);
  assert.equal(
    await writerFailure(operation, run, options([job()], 101)),
    undefined,
  );
  assert.equal(
    await writerFailure(
      operation,
      { ...run, conclusion: "success" },
      {
        fetcher: () => {
          throw Error("must not fetch");
        },
      },
    ),
    undefined,
  );
});
