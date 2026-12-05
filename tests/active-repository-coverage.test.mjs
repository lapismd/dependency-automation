import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import YAML from "yaml";
import { loadAllowlist, loadPolicy } from "../src/github.mjs";

const newlyReviewed = [
  "dependency-automation",
  "lapis-maintenance",
  "lapis-website",
  "lapis-plugin-terminal",
  "lapis-plugin-beancount",
  "lapis-mobile",
  "lapis-community",
];
test("reviewed public npm consumers remain enabled while private Mobile is monitoring-only", async () => {
  const entries = await loadAllowlist();
  for (const name of [
    ...newlyReviewed.filter((name) => name !== "lapis-mobile"),
    "lapis-desktop",
  ]) {
    const entry = entries.find((r) => r.repository === `lapismd/${name}`);
    assert.ok(entry, `missing active consumer ${name}`);
    assert.equal(
      entry.phase,
      "pilot",
      `${name} must be enabled in the active coordinator phase`,
    );
    assert.equal(
      entry.holdReason,
      undefined,
      `${name} must use normal source/qualification gates rather than a blanket policy disable`,
    );
  }
  const policy = await loadPolicy();
  assert(policy.monitoring.repositories.includes("lapismd/lapis-mobile"));
  assert(!entries.some((entry) => entry.repository === "lapismd/lapis-mobile"));
  assert.deepEqual([...policy.monitoring.excludedRepositories].sort(), [
    "lapismd/agent-redaction",
    "lapismd/ai-controller",
    "lapismd/ai-host",
    "lapismd/nostr-auth",
    "lapismd/terminal-host",
  ]);
  assert(policy.monitoring.repositories.includes("lapismd/nostr-relay"));
  for (const name of policy.monitoring.excludedRepositories) {
    const entry = entries.find((r) => r.repository === name);
    assert.ok(
      !entry || (entry.phase === "full" && entry.holdReason),
      `${name} must remain write-excluded`,
    );
  }
});
test("every newly enabled consumer has a repository-restricted read-only App readiness option", async () => {
  const workflow = YAML.parse(
    await readFile(
      new URL("../.github/workflows/app-readiness.yml", import.meta.url),
      "utf8",
    ),
  );
  for (const name of newlyReviewed)
    assert.ok(
      workflow.on.workflow_dispatch.inputs.repository.options.includes(name),
      `missing readiness option ${name}`,
    );
  const token = workflow.jobs.readiness.steps.find((s) => s.id === "app");
  assert.equal(token.with.repositories, "${{ inputs.repository }}");
  assert.equal(token.with["permission-contents"], "read");
  assert.equal(token.with["permission-pull-requests"], "read");
});
