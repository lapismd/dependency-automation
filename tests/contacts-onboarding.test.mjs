import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import YAML from "yaml";
import { loadAllowlist } from "../src/github.mjs";
import { loadCompletionPolicy } from "../src/completion.mjs";

const repository = "lapismd/lapis-plugin-contacts";

test("Contacts is an ordinary pilot entry with exact completion workflows", async () => {
  const entries = await loadAllowlist();
  const entry = entries.find((e) => e.repository === repository);
  assert.ok(entry, "Contacts must be configured");
  assert.equal(entry.phase, "pilot");
  assert.equal(entry.holdReason, undefined);
  const policy = await loadCompletionPolicy(entries);
  assert.deepEqual(
    policy.repositories[repository].map(({ id, path }) => [id, path]),
    [
      [442240354, ".github/workflows/ci.yml"],
      [443114352, ".github/workflows/publish-storybook-pages.yml"],
    ],
  );
  assert.ok(!policy.heldObservers.includes(repository));
});

test("Contacts has a repository-restricted read-only readiness option", async () => {
  const workflow = YAML.parse(
    await readFile(
      new URL("../.github/workflows/app-readiness.yml", import.meta.url),
      "utf8",
    ),
  );
  assert.ok(
    workflow.on.workflow_dispatch.inputs.repository.options.includes(
      "lapis-plugin-contacts",
    ),
  );
});
