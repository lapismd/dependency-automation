import assert from "node:assert/strict";
import test from "node:test";
import { channelFixture } from "./channel-fixtures.mjs";
import { options } from "./channel-fixtures.mjs";
import { intakeHash } from "../src/canonical-intake.mjs";
import { dependencies } from "../src/policy.mjs";
import { emptyState, planWaves } from "../src/waves.mjs";
import {
  canonicalPreparationHold,
  canonicalPreparationAttention,
  canonicalDevelopmentUpdate,
} from "../src/canonical-admission.mjs";

const core = "@lapismd/design-core";
const identity = "sha512-" + Buffer.alloc(64, 9).toString("base64");
function fixture() {
  const graph = channelFixture(),
    repo = graph.repositories[1];
  const coordinates = [
    ["@lapis-notes/api", "0.6.7", "0.6.10"],
    ["@lapis-notes/ui", "0.2.2", "0.2.6"],
    ["@lapis-notes/workspace", "0.4.7", "0.4.9"],
    [core, "0.13.4", "0.13.5"],
  ];
  const manifest = repo.manifests[0].manifest;
  repo.lock.packages = {};
  const updates = coordinates.map(([name, current, target]) => {
    manifest.devDependencies[name] = `^${current}`;
    repo.lock.importers["."].devDependencies[name] = {
      specifier: `^${current}`,
      version: current,
    };
    repo.lock.packages[`${name}@${current}`] = {
      resolution: { integrity: identity },
    };
    return {
      name,
      current,
      target,
      range: `^${current}`,
      targetRange: `^${target}`,
      repository: repo.repository,
      path: "package.json",
      type: "devDependencies",
      compatibility: "compatible",
      updateType: "patch",
      releaseIntent: null,
    };
  });
  graph.available[core] = ["0.13.4", "0.13.5"];
  graph.stableCandidates[core] = ["0.13.4", "0.13.5"];
  graph.registry[core]["0.13.5"] = { integrity: identity };
  const policy = {
    schemaVersion: 2,
    kind: "workspace-dependency-intake",
    lockClosure: "registry-transitives",
    repository: repo.repository,
    slot: "framework-registry",
    dependencies: coordinates.map(([name]) => name),
    manifests: ["package.json"],
    chapters: ["spec/src/packages.md", "spec/src/governance.md"],
  };
  const policyBytes = JSON.stringify(policy);
  repo.canonicalIntake = {
    policy,
    policyBytes,
    sha256: intakeHash(policyBytes),
  };
  const node = {
    repository: repo.repository,
    sourceSha: repo.sourceSha,
    updates,
    acceptance: { state: "qualified" },
    holds: [],
    waits: [
      {
        package: "@lapis-notes/api",
        reason: "upstream qualification required",
      },
    ],
  };
  return { graph, repo, node };
}

test("preparation explanations distinguish source scope, compatibility and unverified evidence", () => {
  const f = fixture();
  const update = {
    ...f.node.updates[0],
    name: "@lapis-notes/history",
    current: "0.4.0",
    target: "0.5.1",
    compatibility: "breaking",
    path: "packages/web/package.json",
  };
  const before = JSON.stringify(f);
  const outside = canonicalPreparationAttention(f.repo, f.node, update);
  assert.match(outside.detail, /only allows/);
  assert.match(outside.detail, /patch-only.*compatibility review/);
  assert.match(
    outside.remediation,
    /adding it to the policy alone cannot authorize a breaking upgrade/,
  );
  const path = canonicalPreparationAttention(f.repo, f.node, {
    ...f.node.updates[0],
    path: "packages/web/package.json",
  });
  assert.match(path.detail, /does not include packages\/web\/package.json/);
  const breaking = canonicalPreparationAttention(f.repo, f.node, {
    ...f.node.updates[0],
    compatibility: "breaking",
    target: "0.7.0",
  });
  assert.match(breaking.summary, /manual compatibility upgrade/);
  assert.match(breaking.remediation, /manual upgrade PR/);
  assert.equal(
    JSON.stringify(f),
    before,
    "explanations must not change admission inputs",
  );
  f.repo.canonicalIntake.sha256 = "f".repeat(64);
  const unknown = canonicalPreparationAttention(f.repo, f.node, update);
  assert.match(unknown.summary, /could not be verified/);
  assert.doesNotMatch(unknown.detail, /only allows/);
  assert.match(unknown.remediation, /Recollect/);
});

test("canonical workspace preparation accepts reviewed scoped channel patches without changing raw availability or waits", () => {
  const f = fixture(),
    before = JSON.stringify(f);
  assert.deepEqual(f.graph.available["@lapis-notes/api"], ["0.1.0"]);
  assert.equal(canonicalPreparationHold(f.repo, f.node, f.graph), null);
  assert.equal(canonicalDevelopmentUpdate(f.repo, f.node, f.graph), false);
  assert.equal(JSON.stringify(f), before);
});

test("uncertain operation observes an owned failed candidate on its reviewed scoped channel", () => {
  const f = fixture();
  f.graph.edges = f.graph.repositories.flatMap((repo) =>
    repo.manifests.flatMap((entry) =>
      dependencies(entry.manifest, repo.workspace).map((edge) => ({
        ...edge,
        repository: repo.repository,
        path: entry.path,
        consumer: entry.manifest.name,
      })),
    ),
  );
  const writer = { ...options, writes: true, runId: "123" },
    reviewedChannel = f.graph.channelPolicySha256;
  const scopedUpdate = f.node.updates.find(
    (update) => update.name === "@lapis-notes/workspace",
  );
  assert.ok(
    !f.graph.available[scopedUpdate.name].includes(scopedUpdate.target),
  );
  const previous = emptyState();
  previous.operations["c".repeat(64)] = {
    id: "c".repeat(64),
    repository: f.repo.repository,
    sourceSha: f.repo.sourceSha,
    policyRevision: writer.policyRevision,
    targets: [
      {
        name: scopedUpdate.name,
        target: scopedUpdate.target,
        path: scopedUpdate.path,
        type: scopedUpdate.type,
      },
    ],
    status: "admitted",
    runId: "122",
  };
  previous.releases[scopedUpdate.name] = {
    name: scopedUpdate.name,
    repository: "lapismd/lapis-notes",
    sourceSha: f.graph.repositories[0].sourceSha,
    baseline: scopedUpdate.target,
    requires: [
      {
        name: core,
        type: "dependencies",
        target: "0.13.5",
      },
    ],
    status: "waiting",
    policyRevision: writer.policyRevision,
  };

  const head = "d".repeat(40),
    candidate = structuredClone(f.repo);
  candidate.sourceSha = head;
  candidate.visibility = "public";
  candidate.manifests.find(
    (entry) => entry.path === scopedUpdate.path,
  ).manifest[scopedUpdate.type][scopedUpdate.name] = scopedUpdate.targetRange;
  candidate.lock.importers["."][scopedUpdate.type][scopedUpdate.name] = {
    specifier: scopedUpdate.targetRange,
    version: scopedUpdate.target,
  };
  f.repo.evidence.prs.push({
    number: 1,
    user: { login: writer.botLogin },
    head: { ref: "lapis-dependencies/lapis-first-party", sha: head },
    commits: [
      {
        author: { login: writer.botLogin },
        commit: { author: { name: "Bot", email: "bot@example.com" } },
      },
    ],
    qualification: { state: "failed", reason: "current CI failure" },
    candidate,
  });

  f.graph.channelPolicySha256 = "0".repeat(64);
  const stale = planWaves(f.graph, previous, writer),
    stalePolicy = stale.report.nodes.find(
      (node) => node.repository === f.repo.repository,
    );
  assert.equal(stalePolicy.status, "uncertain");
  assert.equal(stale.state.operations["c".repeat(64)].status, "admitted");
  assert.ok(stalePolicy.holds.some((hold) => hold.includes("no observed PR")));

  f.graph.channelPolicySha256 = reviewedChannel;
  const first = planWaves(f.graph, previous, writer),
    retried = first.report.nodes.find(
      (node) => node.repository === f.repo.repository,
    );
  assert.equal(retried.status, "admitted");
  assert.ok(!retried.holds.some((hold) => hold.includes("no observed PR")));
  assert.ok(retried.admittedUpdates.length > 0);
  assert.ok(
    !retried.admittedUpdates.some(
      (update) => update.name === scopedUpdate.name,
    ),
  );
  assert.equal(
    first.state.operations["c".repeat(64)].status,
    "observed-on-branch",
  );

  const replacement = structuredClone(f.repo),
    replacementHead = "e".repeat(40);
  replacement.sourceSha = replacementHead;
  replacement.visibility = "public";
  for (const update of retried.admittedUpdates) {
    replacement.manifests.find((entry) => entry.path === update.path).manifest[
      update.type
    ][update.name] = update.targetRange;
    replacement.lock.importers["."][update.type][update.name] = {
      specifier: update.targetRange,
      version: update.target,
    };
  }
  f.repo.evidence.prs[0].head.sha = replacementHead;
  f.repo.evidence.prs[0].candidate = replacement;
  assert.equal(
    replacement.manifests[0].manifest[scopedUpdate.type][scopedUpdate.name],
    scopedUpdate.range,
  );
  const afterRewrite = planWaves(f.graph, first.state, {
    ...writer,
    runId: "124",
  }).report.nodes.find((node) => node.repository === f.repo.repository);
  assert.equal(afterRewrite.status, "admitted");
  assert.ok(!afterRewrite.holds.some((hold) => hold.includes("c".repeat(64))));

  const legacy = structuredClone(first.state);
  legacy.operations["c".repeat(64)].status = "uncertain";
  legacy.operations["c".repeat(64)].reason =
    "candidate observation was not persisted by the older planner";
  const unproven = structuredClone(legacy);
  for (const operation of Object.values(unproven.operations))
    if (operation.id !== "c".repeat(64)) delete operation.runId;
  const withoutWriterRun = planWaves(f.graph, unproven, {
    ...writer,
    runId: "124",
  });
  assert.equal(
    withoutWriterRun.report.nodes.find(
      (node) => node.repository === f.repo.repository,
    ).status,
    "uncertain",
  );
  assert.equal(
    withoutWriterRun.state.operations["c".repeat(64)].status,
    "uncertain",
  );
  const backfilled = planWaves(f.graph, legacy, {
      ...writer,
      runId: "124",
    }),
    afterBackfill = backfilled.report.nodes.find(
      (node) => node.repository === f.repo.repository,
    );
  assert.equal(afterBackfill.status, "admitted");
  assert.equal(
    backfilled.state.operations["c".repeat(64)].status,
    "observed-on-branch",
  );
});

test("canonical workspace preparation splits a complete policy subset from an unrelated update", () => {
  const f = fixture();
  const unrelated = {
    ...f.node.updates[0],
    name: "@lapismd/unrelated",
    current: "1.0.0",
    target: "1.0.1",
    range: "^1.0.0",
    targetRange: "^1.0.1",
  };
  f.node.updates.push(unrelated);
  assert.equal(
    canonicalPreparationHold(f.repo, f.node, f.graph, f.node.updates[0]),
    null,
  );
  assert.match(
    canonicalPreparationHold(f.repo, f.node, f.graph, unrelated),
    /does not support/,
  );
  assert.match(
    canonicalPreparationHold(f.repo, f.node, f.graph),
    /does not support/,
  );
});

for (const [label, change] of [
  [
    "forged integrity",
    (f) => {
      f.graph.registry["@lapis-notes/api"]["0.6.10"].integrity = identity;
    },
  ],
  [
    "moved channel",
    (f) => {
      f.graph.registry["@lapis-notes/api"]["0.6.10"].publication.channel.tags =
        [];
    },
  ],
  [
    "wrong attested source",
    (f) => {
      f.graph.registry["@lapis-notes/api"][
        "0.6.10"
      ].publication.proof.sourceSha = "f".repeat(40);
    },
  ],
  [
    "unknown publication",
    (f) => {
      f.graph.registry["@lapis-notes/api"]["0.6.10"].publication.state =
        "unknown";
    },
  ],
  [
    "stale policy",
    (f) => {
      f.graph.channelPolicySha256 = "0".repeat(64);
    },
  ],
  [
    "wrong exact dependency type",
    (f) => {
      const m = f.repo.manifests[0].manifest,
        entry = f.repo.lock.importers["."];
      m.dependencies = {
        "@lapis-notes/api": m.devDependencies["@lapis-notes/api"],
      };
      delete m.devDependencies["@lapis-notes/api"];
      entry.dependencies = {
        "@lapis-notes/api": entry.devDependencies["@lapis-notes/api"],
      };
      delete entry.devDependencies["@lapis-notes/api"];
      f.node.updates[0].type = "dependencies";
    },
  ],
  [
    "unscoped repository",
    (f) => {
      const repository = "lapismd/plugin-registry";
      f.repo.repository = f.node.repository = repository;
      for (const update of f.node.updates) update.repository = repository;
      f.repo.canonicalIntake.policy.repository = repository;
      f.repo.canonicalIntake.policyBytes = JSON.stringify(
        f.repo.canonicalIntake.policy,
      );
      f.repo.canonicalIntake.sha256 = intakeHash(
        f.repo.canonicalIntake.policyBytes,
      );
    },
  ],
])
  test(`canonical workspace channel preparation preserves ${label} hold`, () => {
    const f = fixture();
    change(f);
    assert.match(
      canonicalPreparationHold(f.repo, f.node, f.graph),
      /does not support/,
    );
  });
