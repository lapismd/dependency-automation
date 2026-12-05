import test from "node:test";
import assert from "node:assert/strict";
import { workspaceIntakeDigestSlot } from "../src/canonical-workspace-slot.mjs";
import YAML from "yaml";
import {
  workspaceIntakeFacts,
  workspaceIntakeSlot,
  prepareWorkspaceIntake,
} from "../src/canonical-workspace.mjs";

const name = "@lapismd/foundation",
  integrity = `sha512-${"a".repeat(86)}==`;
const policy = {
  schemaVersion: 2,
  kind: "workspace-dependency-intake",
  repository: "lapismd/consumer",
  slot: "framework-registry",
  dependencies: [name],
  manifests: ["package.json", "packages/other/package.json"],
  chapters: ["spec/src/dependencies.md"],
  lockClosure: "registry-transitives",
};
function files(root = "1.0.0", other = "1.1.0") {
  const manifest = (version) =>
    JSON.stringify({ dependencies: { [name]: `^${version}` } });
  return {
    "package.json": manifest(root),
    "packages/other/package.json": manifest(other),
    "pnpm-workspace.yaml": "packages: [packages/*]\n",
    "pnpm-lock.yaml": YAML.stringify({
      lockfileVersion: "9.0",
      importers: Object.fromEntries(
        [
          [".", root],
          ["packages/other", other],
        ].map(([path, version]) => [
          path,
          { dependencies: { [name]: { specifier: `^${version}`, version } } },
        ]),
      ),
      packages: Object.fromEntries(
        [root, other].map((version) => [
          `${name}@${version}`,
          { resolution: { integrity } },
        ]),
      ),
      snapshots: {},
    }),
  };
}
function input() {
  const before = files(),
    after = files("1.0.1");
  const chapter = workspaceIntakeSlot(
    policy,
    workspaceIntakeFacts(policy, before),
  );
  const policyBytes = JSON.stringify(policy);
  return {
    repository: policy.repository,
    sourceSha: "a".repeat(40),
    headSha: "a".repeat(40),
    policyBytes,
    currentPolicyBytes: policyBytes,
    before,
    after,
    baseChapters: { [policy.chapters[0]]: `# Dependencies\n\n${chapter}\n` },
    currentChapters: { [policy.chapters[0]]: `# Dependencies\n\n${chapter}\n` },
    changedFiles: ["package.json", "pnpm-lock.yaml"],
    admittedUpdates: [
      {
        repository: policy.repository,
        path: "package.json",
        type: "dependencies",
        name,
        current: "1.0.0",
        target: "1.0.1",
        targetRange: "^1.0.1",
        compatibility: "compatible",
        integrity,
      },
    ],
  };
}
test("records independent importer identities and prepares only the admitted compatible patch", () => {
  const data = input();
  const facts = workspaceIntakeFacts(policy, data.before);
  assert.equal(
    facts.manifests["package.json"].dependencies[name].version,
    "1.0.0",
  );
  assert.equal(
    facts.manifests["packages/other/package.json"].dependencies[name].version,
    "1.1.0",
  );
  const prepared = prepareWorkspaceIntake(data);
  assert.match(prepared.outputs[policy.chapters[0]], /1\.0\.1/);
  assert.match(prepared.outputs[policy.chapters[0]], /1\.1\.0/);
});
test("independent identities never authorize an unadmitted importer or integrity change", () => {
  const data = input();
  data.after = files("1.0.1", "1.1.1");
  data.changedFiles.push("packages/other/package.json");
  assert.throws(
    () => prepareWorkspaceIntake(data),
    /unadmitted|target|admitted/,
  );
  const corrupt = input(),
    lock = YAML.parse(corrupt.after["pnpm-lock.yaml"]);
  lock.packages[`${name}@1.1.0`].resolution.integrity =
    `sha512-${"b".repeat(86)}==`;
  corrupt.after["pnpm-lock.yaml"] = YAML.stringify(lock);
  assert.throws(() => prepareWorkspaceIntake(corrupt), /integrity|unadmitted/);
});

test("source-reviewed compact slots bind the full facts without permitting authored changes", () => {
  const data = input(),
    path = policy.chapters[0];
  const slot = workspaceIntakeDigestSlot(
    policy,
    workspaceIntakeFacts(policy, data.before),
  );
  data.baseChapters[path] = data.currentChapters[path] =
    `# Dependencies\n\n${slot}\n`;
  const result = prepareWorkspaceIntake(data);
  assert.ok(!result.outputs[path].includes("| Manifest"));
  assert.ok(
    result.outputs[path].includes(
      workspaceIntakeDigestSlot(
        policy,
        workspaceIntakeFacts(policy, data.after),
      ),
    ),
  );
  data.baseChapters[path] = data.currentChapters[path] = data.baseChapters[
    path
  ].replace("qualification remains separate", "qualification passed");
  assert.throws(() => prepareWorkspaceIntake(data), /stale|manually changed/);
});

test("a patch to the second minor line preserves the unchanged first identity", () => {
  const data = input();
  data.after = files("1.0.0", "1.1.1");
  data.changedFiles = ["packages/other/package.json", "pnpm-lock.yaml"];
  data.admittedUpdates[0] = {
    ...data.admittedUpdates[0],
    path: "packages/other/package.json",
    current: "1.1.0",
    target: "1.1.1",
    targetRange: "^1.1.1",
  };
  assert.match(
    prepareWorkspaceIntake(data).outputs[policy.chapters[0]],
    /1\.1\.1/,
  );
});

function overriddenInput() {
  const data = input();
  data.before = files("1.0.0", "1.0.0");
  data.after = files("1.0.1", "1.0.1");
  for (const [side, version] of [
    ["before", "1.0.0"],
    ["after", "1.0.1"],
  ]) {
    data[side]["pnpm-workspace.yaml"] = YAML.stringify({
      packages: ["packages/*"],
      overrides: { [name]: version },
    });
    const lock = YAML.parse(data[side]["pnpm-lock.yaml"]);
    lock.overrides = { [name]: version };
    data[side]["pnpm-lock.yaml"] = YAML.stringify(lock);
  }
  const chapter = workspaceIntakeSlot(
    policy,
    workspaceIntakeFacts(policy, data.before),
  );
  data.baseChapters[policy.chapters[0]] = data.currentChapters[
    policy.chapters[0]
  ] = `# Dependencies\n\n${chapter}\n`;
  data.changedFiles.push("pnpm-workspace.yaml", "packages/other/package.json");
  data.admittedUpdates.push({
    ...data.admittedUpdates[0],
    path: "packages/other/package.json",
  });
  return data;
}
test("prepares an existing exact workspace override with its fully admitted patch", () => {
  assert.ok(
    prepareWorkspaceIntake(overriddenInput()).outputs[policy.chapters[0]],
  );
});
test("workspace overrides cannot add scope, diverge from locked identities or move unselected pins", () => {
  for (const overrides of [
    { [name]: "1.0.2" },
    { [name]: "^1.0.1" },
    { [name]: "1.0.1", unselected: "2.0.0" },
    {},
  ]) {
    const data = overriddenInput();
    data.after["pnpm-workspace.yaml"] = YAML.stringify({
      packages: ["packages/*"],
      overrides,
    });
    assert.throws(() => prepareWorkspaceIntake(data), /workspace settings/);
  }
});

function convergingInput() {
  const data = input();
  data.before = files("1.0.0", "1.0.1");
  data.after = files("1.0.2", "1.0.2");
  data.changedFiles.push("packages/other/package.json");
  data.admittedUpdates = ["package.json", "packages/other/package.json"].map(
    (path, index) => ({
      ...data.admittedUpdates[0],
      path,
      current: index ? "1.0.1" : "1.0.0",
      target: "1.0.2",
      targetRange: "^1.0.2",
    }),
  );
  const chapter = `# Dependencies\n\n${workspaceIntakeSlot(policy, workspaceIntakeFacts(policy, data.before))}\n`;
  data.baseChapters[policy.chapters[0]] = data.currentChapters[
    policy.chapters[0]
  ] = chapter;
  return data;
}
test("compatible importer patches may converge only through identical normalized metadata", () => {
  const data = convergingInput();
  assert.match(
    prepareWorkspaceIntake(data).outputs[policy.chapters[0]],
    /1\.0\.2/,
  );
});
test("converging versions with distinct package metadata remain held", () => {
  const data = convergingInput(),
    lock = YAML.parse(data.before["pnpm-lock.yaml"]);
  lock.packages[`${name}@1.0.0`].peerDependencies = { svelte: "^4" };
  data.before["pnpm-lock.yaml"] = YAML.stringify(lock);
  assert.throws(() => prepareWorkspaceIntake(data), /ambiguous|unadmitted/);
});

test("workspace links remain source-owned even when the package also has a registry edge", () => {
  const data = input();
  for (const side of ["before", "after"]) {
    const manifest = JSON.parse(data[side]["package.json"]);
    manifest.optionalDependencies = { [name]: "workspace:*" };
    data[side]["package.json"] = JSON.stringify(manifest);
    const lock = YAML.parse(data[side]["pnpm-lock.yaml"]);
    lock.importers["."].optionalDependencies = {
      [name]: {
        specifier: "workspace:*",
        version: "link:./packages/foundation",
      },
    };
    data[side]["pnpm-lock.yaml"] = YAML.stringify(lock);
  }
  const chapter = `# Dependencies\n\n${workspaceIntakeSlot(policy, workspaceIntakeFacts(policy, data.before))}\n`;
  data.baseChapters[policy.chapters[0]] = data.currentChapters[
    policy.chapters[0]
  ] = chapter;
  prepareWorkspaceIntake(data);
  const changed = JSON.parse(data.after["package.json"]);
  changed.optionalDependencies[name] = "workspace:~";
  data.after["package.json"] = JSON.stringify(changed);
  assert.throws(() => prepareWorkspaceIntake(data), /unrelated manifest/);
});
