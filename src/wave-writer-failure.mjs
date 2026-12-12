import { requestJson } from "./github.mjs";
/** Fixed public labels only: never project raw logs, arbitrary step text or other jobs. */
export async function writerFailure(operation, run, options) {
  if (
    run.conclusion !== "failure" ||
    !Number.isSafeInteger(run.run_attempt) ||
    run.run_attempt < 1
  )
    return;
  const page = await requestJson(
    `https://api.github.com/repos/lapismd/dependency-automation/actions/runs/${operation.runId}/attempts/${run.run_attempt}/jobs?per_page=100`,
    options,
  );
  if (
    !Array.isArray(page.jobs) ||
    page.total_count !== page.jobs.length ||
    page.jobs.length > 100
  )
    return;
  const jobs = page.jobs.filter(
    (job) =>
      job.run_id === Number(operation.runId) &&
      job.name?.startsWith(`reconcile (${operation.repository},`),
  );
  if (
    jobs.length !== 1 ||
    jobs[0].conclusion !== "failure" ||
    !Array.isArray(jobs[0].steps)
  )
    return;
  const failed = jobs[0].steps.filter((step) => step.conclusion === "failure");
  if (failed.length !== 1) return;
  const step = failed[0].name;
  if (/^Run actions\/create-github-app-token@/.test(step)) return "app-access";
  return new Map([
    ["Require installation credentials before writes", "app-credentials"],
    ["Qualify coordinator audit before App minting", "coordinator-audit"],
    ["Resolve candidate graph before App minting", "candidate-preflight"],
    ["Revalidate wave source and repair ownership", "source-revalidation"],
    ["Reconcile published versions", "dependency-update"],
  ]).get(step);
}
