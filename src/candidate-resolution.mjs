import { isDeepStrictEqual } from "node:util";
import { verifyCandidatePatches } from "./candidate-inputs.mjs";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import YAML from "yaml";
import semver from "semver";
import { intakeHash, validateIntakePolicy } from "./canonical-intake.mjs";
import {
  workspaceIntakeFacts,
  verifyWorkspaceLockClosure,
} from "./canonical-workspace.mjs";

/** Resolve data-only immutable source inputs without App, npm, hook or lifecycle
 * credentials. Never run source-owned commands in this preparation boundary.
 */
export async function resolveCandidate(repo, updates, run = execFileSync) {
  const evidence = repo.canonicalIntake;
  if (
    !/^[a-f0-9]{40}$/.test(repo.sourceSha ?? "") ||
    typeof evidence?.policyBytes !== "string" ||
    intakeHash(evidence.policyBytes) !== evidence.sha256 ||
    JSON.stringify(JSON.parse(evidence.policyBytes)) !==
      JSON.stringify(evidence.policy)
  )
    throw Error(
      "Candidate resolution requires immutable source policy evidence",
    );
  const policy = validateIntakePolicy(
    repo.canonicalIntake?.policy,
    repo.repository,
  );
  if (policy.schemaVersion !== 2)
    throw Error("Candidate resolution requires a workspace intake policy");
  const rootManifest = repo.manifests.find(
    (m) => m.path === "package.json",
  )?.manifest;
  const manager = /^pnpm@(\d+\.\d+\.\d+)$/.exec(
    rootManifest?.packageManager ?? "",
  )?.[1];
  if (!manager || !updates.length)
    throw Error(
      "Candidate resolution requires exact pnpm and selected targets",
    );
  const manifests = Object.fromEntries(
    repo.manifests.map(({ path, manifest }) => {
      if (!/^(?:[a-zA-Z0-9_-]+\/)*package\.json$/.test(path))
        throw Error("Unsafe candidate manifest path");
      return [path, structuredClone(manifest)];
    }),
  );
  const workspace = structuredClone(repo.workspace);
  const before = {
    "pnpm-workspace.yaml": YAML.stringify(repo.workspace),
    "pnpm-lock.yaml": YAML.stringify(repo.lock),
    ...Object.fromEntries(
      Object.entries(manifests).map(([p, m]) => [p, JSON.stringify(m)]),
    ),
  };
  for (const u of updates) {
    if (
      u.repository !== repo.repository ||
      !policy.manifests.includes(u.path) ||
      !policy.dependencies.includes(u.name) ||
      u.compatibility !== "compatible" ||
      !semver.valid(u.target) ||
      semver.prerelease(u.target) ||
      ![null, "patch"].includes(semver.diff(u.current, u.target)) ||
      !semver.satisfies(u.target, u.targetRange)
    )
      throw Error("Unadmitted candidate target");
    const declaration = manifests[u.path]?.[u.type]?.[u.name];
    if (typeof declaration !== "string")
      throw Error("Missing candidate declaration");
    if (declaration.startsWith("catalog:")) {
      const name = declaration.slice(8);
      const catalog = name ? workspace.catalogs?.[name] : workspace.catalog;
      if (!catalog?.[u.name]) throw Error("Missing candidate catalog");
      catalog[u.name] = u.targetRange;
    } else manifests[u.path][u.type][u.name] = u.targetRange;
    if (workspace.overrides?.[u.name] === u.current)
      workspace.overrides[u.name] = u.target;
  }
  const patches = verifyCandidatePatches(repo);
  const root = await mkdtemp(join(tmpdir(), "lapis-candidate-preflight-"));
  try {
    const put = async (p, bytes) => {
      await mkdir(dirname(join(root, p)), { recursive: true });
      await writeFile(join(root, p), bytes);
    };
    for (const [p, m] of Object.entries(manifests))
      await put(p, JSON.stringify(m));
    for (const [path, bytes] of Object.entries(patches)) await put(path, bytes);
    await put("pnpm-workspace.yaml", YAML.stringify(workspace));
    await put("pnpm-lock.yaml", before["pnpm-lock.yaml"]);
    await run(
      "corepack",
      [
        `pnpm@${manager}`,
        "install",
        "--lockfile-only",
        "--ignore-scripts",
        "--ignore-pnpmfile",
      ],
      {
        cwd: root,
        encoding: "utf8",
        timeout: 10 * 60 * 1000,
        maxBuffer: 4 * 1024 * 1024,
        env: {
          PATH: process.env.PATH,
          HOME: root,
          CI: "true",
          COREPACK_HOME: process.env.COREPACK_HOME || join(root, ".corepack"),
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const after = {};
    for (const p of Object.keys(before))
      after[p] = await readFile(join(root, p), "utf8");
    const oldFacts = workspaceIntakeFacts(policy, before),
      facts = workspaceIntakeFacts(policy, after);
    for (const [path, groups] of Object.entries(oldFacts.manifests))
      for (const [type, entries] of Object.entries(groups))
        for (const [name, old] of Object.entries(entries)) {
          const selected = updates.find(
            (u) => u.path === path && u.type === type && u.name === name,
          );
          if (
            !selected &&
            !isDeepStrictEqual(old, facts.manifests[path]?.[type]?.[name])
          )
            throw Error("Candidate resolution changes an unadmitted importer");
        }
    for (const u of updates) {
      const fact = facts.manifests[u.path]?.[u.type]?.[u.name];
      if (
        !fact ||
        fact.range !== u.targetRange ||
        (u.type !== "peerDependencies" &&
          (fact.version !== u.target || fact.integrity !== u.integrity))
      )
        throw Error(
          "Candidate resolution differs from admitted version or registry integrity",
        );
    }
    verifyWorkspaceLockClosure(
      repo.lock,
      YAML.parse(after["pnpm-lock.yaml"]),
      policy,
      oldFacts,
      facts,
    );
    return {
      repository: repo.repository,
      sourceSha: repo.sourceSha,
      state: "prepared",
      targets: updates.map((u) => ({
        path: u.path,
        name: u.name,
        target: u.target,
      })),
    };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
