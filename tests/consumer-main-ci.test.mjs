import assert from "node:assert/strict";
import test from "node:test";
import { consumerChecks } from "../src/consumer-ci.mjs";
test("functional consumer workflows cover main and build Community before self-import checks", () => {
  for (const repository of ["lapismd/ai-host", "lapismd/lapis-community"]) {
    const workflow = consumerChecks(repository, "pnpm@10.32.1", {});
    assert.deepEqual(workflow.on.push, { branches: ["main"] });
    assert.deepEqual(workflow.permissions, { contents: "read" });
    assert.equal(
      workflow.jobs.check.steps.some((s) =>
        /npm publish|release:publish/.test(s.run ?? ""),
      ),
      false,
    );
    if (repository.endsWith("lapis-community")) {
      const commands = workflow.jobs.check.steps.map((s) => s.run);
      assert(commands.indexOf("pnpm build") < commands.indexOf("pnpm check"));
    }
  }
});
