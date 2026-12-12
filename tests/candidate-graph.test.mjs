import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalPreparationHold,
  canonicalWorkspaceUpdate,
} from "../src/canonical-admission.mjs";
import { fixture } from "./helpers/candidate-graph-fixture.mjs";
const explorer = "@lapis-notes/file-explorer",
  api = "@lapis-notes/api";
for (const repository of [
  "lapis-plugin-notebook",
  "lapis-plugin-tasks",
  "lapis-server",
])
  test(`${repository}: reject File Explorer's transitive API migration before writer admission`, () => {
    const f = fixture(repository),
      before = structuredClone(f);
    assert.match(
      canonicalPreparationHold(f.repo, f.node, f.graph),
      /file-explorer.*api.*\^0\.12\.0/i,
    );
    const update = f.node.updates.find((u) => u.name === explorer);
    assert.equal(
      canonicalWorkspaceUpdate(f.repo, f.node, f.graph, update),
      false,
    );
    assert.deepEqual(f, before);
  });
test("a patch retaining the locked API cohort remains eligible", () => {
  const f = fixture("lapis-plugin-tasks");
  f.graph.registry[explorer]["0.2.14"].dependencies[api] = "^0.6.0";
  assert.equal(canonicalPreparationHold(f.repo, f.node, f.graph), null);
});
