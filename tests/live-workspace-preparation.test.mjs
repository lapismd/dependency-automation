import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import test from "node:test";
import YAML from "yaml";
import { intakeHash } from "../src/canonical-intake.mjs";
import {
  workspaceIntakeFacts,
  workspaceIntakeSlot,
  prepareWorkspaceIntake,
} from "../src/canonical-workspace.mjs";
import { repositoryConfig } from "../src/renovate.mjs";
import { dependencies } from "../src/policy.mjs";
const load = (name) =>
  JSON.parse(
    gunzipSync(
      readFileSync(
        new URL(
          `./fixtures/${name}-workspace-candidate.json.gz`,
          import.meta.url,
        ),
      ),
    ),
  );
function input() {
  const f = load("plugins192"),
    policy = JSON.parse(f.policyBytes);
  const facts = workspaceIntakeFacts(policy, f.before);
  const chapters = Object.fromEntries(
    policy.chapters.map((path) => [
      path,
      "# Source contract\n\n" +
        workspaceIntakeSlot(policy, facts, path) +
        "\nAuthored source contract.\n",
    ]),
  );
  f.admittedUpdates = f.admittedUpdates.map((update) => ({
    ...update,
    integrity: YAML.parse(f.after["pnpm-lock.yaml"]).packages[
      `${update.name}@${update.target}`
    ].resolution.integrity,
  }));
  return {
    ...f,
    headSha: f.sourceSha,
    currentPolicyBytes: f.policyBytes,
    baseChapters: chapters,
    currentChapters: structuredClone(chapters),
    changedFiles: Object.keys(f.before).filter(
      (path) => f.before[path] !== f.after[path],
    ),
  };
}
test("actual Plugins192 registry patch tolerates only third-party peer-context refresh", () => {
  assert(prepareWorkspaceIntake(input()).outputs);
});
for (const [label, mutate] of [
  [
    "a direct third-party package change",
    (lock) => {
      lock.importers["packages/bases"].dependencies.peaql.version = "0.1.26";
    },
  ],
  [
    "an unadmitted first-party peer",
    (lock) => {
      lock.importers["packages/bases"].dependencies.peaql.version +=
        "(@lapismd/agent-ui@9.0.0)";
    },
  ],
  [
    "an unadmitted first-party package identity",
    (lock) => {
      lock.packages["@lapismd/mira@0.2.0"].resolution.integrity =
        "sha512-" + "a".repeat(86) + "==";
    },
  ],
])
  test(`Plugins192 still rejects ${label}`, () => {
    const d = input(),
      lock = YAML.parse(d.after["pnpm-lock.yaml"]);
    mutate(lock);
    d.after["pnpm-lock.yaml"] = YAML.stringify(lock);
    assert.throws(() => prepareWorkspaceIntake(d), /Canonical intake held/);
  });

test("native rule engine enables the actual Terminal33 shared workspace pin", async () => {
  const f = load("terminal33"),
    p = JSON.parse(f.policyBytes);
  const repo = {
    repository: f.repository,
    sourceSha: f.sourceSha,
    workspace: YAML.parse(f.before["pnpm-workspace.yaml"]),
    lock: YAML.parse(f.before["pnpm-lock.yaml"]),
    manifests: p.manifests.map((path) => ({
      path,
      manifest: JSON.parse(f.before[path]),
    })),
    canonicalIntake: {
      policy: p,
      policyBytes: f.policyBytes,
      sha256: intakeHash(f.policyBytes),
    },
  };
  const integrity = "sha512-" + "a".repeat(86) + "==";
  const updates = f.admittedUpdates.map((u) => ({ ...u, integrity }));
  const node = {
    repository: f.repository,
    sourceSha: f.sourceSha,
    status: "admitted",
    updates,
    admittedUpdates: updates,
  };
  const graph = {
    repositories: [repo],
    packages: [],
    edges: repo.manifests.flatMap((m) =>
      dependencies(m.manifest, repo.workspace).map((e) => ({
        ...e,
        repository: repo.repository,
        path: m.path,
      })),
    ),
    cycles: [],
    available: { "@lapismd/design-core": ["0.13.9"] },
    unpublished: [],
    registry: { "@lapismd/design-core": { "0.13.9": { integrity } } },
    waveAdmission: { nodes: [node] },
  };
  const config = repositoryConfig(repo, graph, process.cwd());
  const { applyPackageRules } =
    await import("renovate/dist/util/package-rules/index.js");
  const effective = await applyPackageRules({
    ...config,
    manager: "npm",
    datasource: "npm",
    depName: "@lapismd/design-core",
    packageName: "@lapismd/design-core",
    packageFile: "pnpm-workspace.yaml",
    depType: "pnpm-workspace.overrides",
    currentValue: "0.13.8",
    currentVersion: "0.13.8",
    updateType: "patch",
  });
  assert.equal(effective.enabled, true);
  assert.match("0.13.9", new RegExp(effective.allowedVersions.slice(1, -1)));
  assert.doesNotMatch(
    "0.14.0",
    new RegExp(effective.allowedVersions.slice(1, -1)),
  );
});
