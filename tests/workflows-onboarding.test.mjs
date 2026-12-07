import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import YAML from "yaml";
import { loadAllowlist } from "../src/github.mjs";
import { loadCompletionPolicy } from "../src/completion.mjs";

const repository = "lapismd/lapis-plugin-workflows";

test("Workflows is an ordinary pilot entry with exact completion workflows", async () => {
  const entries = await loadAllowlist();
  const entry = entries.find((e) => e.repository === repository);
  assert.ok(entry, "Workflows must be configured");
  assert.equal(entry.phase, "pilot");
  assert.equal(entry.holdReason, undefined);
  const policy = await loadCompletionPolicy(entries);
  assert.deepEqual(
    policy.repositories[repository].map(({ id, path }) => [id, path]),
    [
      [443812744, ".github/workflows/ci.yml"],
      [443812746, ".github/workflows/publish-storybook-pages.yml"],
    ],
  );
  assert.ok(!policy.heldObservers.includes(repository));
});

test("Workflows has a repository-restricted read-only readiness option", async () => {
  const workflow = YAML.parse(
    await readFile(
      new URL("../.github/workflows/app-readiness.yml", import.meta.url),
      "utf8",
    ),
  );
  assert.ok(
    workflow.on.workflow_dispatch.inputs.repository.options.includes(
      "lapis-plugin-workflows",
    ),
  );
});

test("Workflows publish notifies dependency consumers from the ci.yml publish job", async () => {
  const root = await mkdtemp(join(tmpdir(), "lapis-workflows-notify-"));
  await mkdir(join(root, ".github/workflows"), { recursive: true });
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({
      name: "@lapis-notes/lapis-plugin-workflows",
      scripts: {},
    }),
  );
  await writeFile(
    join(root, ".github/workflows/ci.yml"),
    "name: CI\non:\n  push:\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: pnpm release:publish\n",
  );
  const ref = "c".repeat(40);
  execFileSync(process.execPath, [
    "scripts/prepare-consumer.mjs",
    root,
    repository,
    ref,
  ]);
  const notify = YAML.parse(
    await readFile(join(root, ".github/workflows/ci.yml"), "utf8"),
  ).jobs["notify-dependencies"];
  assert.deepEqual(notify.needs, ["publish"]);
  assert.equal(notify.if, "always() && needs.publish.result == 'success'");
  assert.equal(
    notify.uses,
    `lapismd/dependency-automation/.github/workflows/notify.yml@${ref}`,
  );
});
