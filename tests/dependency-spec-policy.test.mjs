import assert from "node:assert/strict";
import test from "node:test";
import { dependencySpecPolicy } from "../src/dependency-spec-policy.mjs";

test("dependency policy is author-independent, repeatable and preserves other settings", () => {
  const source =
    'export default defineConfig({ validators: { specFirst: { mode: "mapped", rules: [] } } });';
  const manifest = {
    scripts: { check: "pnpm audit && pnpm spec:check" },
    devDependencies: { "@lapismd/spec-validator": "^0.2.1" },
  };
  const first = dependencySpecPolicy(source, manifest);
  assert.match(first.config, /dependencyUpdates: true/);
  assert.equal(
    first.manifest.devDependencies["@lapismd/spec-validator"],
    "^0.2.2",
  );
  assert.deepEqual(first.manifest.scripts, manifest.scripts);
  assert.equal(manifest.devDependencies["@lapismd/spec-validator"], "^0.2.1");
  assert.deepEqual(dependencySpecPolicy(first.config, first.manifest), first);
});

test("unknown config shapes fail instead of disabling the spec gate", () => {
  for (const config of [
    "export default {validators:{specFirst:false}};",
    "export default factory();",
    "specFirst: {}; specFirst: {};",
  ])
    assert.throws(
      () => dependencySpecPolicy(config, {}),
      /explicit specFirst object/,
    );
});
