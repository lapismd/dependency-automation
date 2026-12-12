import assert from "node:assert/strict";
import test from "node:test";
import { access, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import YAML from "yaml";
import { resolveCandidate } from "../src/candidate-resolution.mjs";
import { fixture } from "./helpers/candidate-graph-fixture.mjs";

for (const repository of [
  "lapis-plugin-notebook",
  "lapis-plugin-tasks",
  "lapis-server",
])
  test(`${repository}: complete resolved lockfile rejects the real candidate before App authority`, async () => {
    const f = fixture(repository),
      before = structuredClone(f);
    let workspace;
    await assert.rejects(
      resolveCandidate(
        f.repo,
        f.node.updates,
        async (command, args, options) => {
          workspace = options.cwd;
          assert.equal(command, "corepack");
          assert.match(args[0], /^pnpm@\d+\.\d+\.\d+$/);
          for (const flag of [
            "--lockfile-only",
            "--ignore-scripts",
            "--ignore-pnpmfile",
          ])
            assert.ok(args.includes(flag));
          for (const name of Object.keys(options.env))
            assert.ok(["PATH", "HOME", "CI", "COREPACK_HOME"].includes(name));
          await assert.rejects(access(join(workspace, ".npmrc")));
          const manifest = JSON.parse(
            await readFile(join(workspace, "package.json"), "utf8"),
          );
          const update = f.node.updates.find(
            (u) => u.name === "@lapis-notes/file-explorer",
          );
          assert.equal(manifest[update.type][update.name], update.targetRange);
          await writeFile(
            join(workspace, "pnpm-lock.yaml"),
            f.raw.after["pnpm-lock.yaml"],
          );
        },
      ),
      /unadmitted first-party package metadata or identity/,
    );
    await assert.rejects(access(workspace));
    assert.deepEqual(f, before);
  });
test("failed package-manager execution cleans up without writer credentials or source mutation", async () => {
  const f = fixture("lapis-plugin-tasks");
  let workspace;
  await assert.rejects(
    resolveCandidate(f.repo, f.node.updates, async (_, __, options) => {
      workspace = options.cwd;
      throw Error("fixture registry unavailable");
    }),
    /registry unavailable/,
  );
  await assert.rejects(access(workspace));
});
