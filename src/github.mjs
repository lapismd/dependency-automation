import { candidatePatchPaths } from "./candidate-inputs.mjs";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import YAML from "yaml";
import semver from "semver";
import {
  intakePolicyPath,
  intakeHash,
  validateIntakePolicy,
} from "./canonical-intake.mjs";
import { monitoringRepositories } from "./maintenance-policy.mjs";
import { httpResponseError } from "./github-response.mjs";
import { publicSourceFileReader } from "./github-public-files.mjs";
import {
  projectionPath,
  projectionInputs,
  projectionHash,
  validateProjectionDescriptor,
  parseProjectionDescriptor,
} from "./artifact-projection.mjs";
import {
  activeManifests,
  dependencies,
  excluded,
  firstParty,
  runtimeCycles,
  availableVersions,
  stableVersions,
  workflowApplies,
} from "./policy.mjs";

export async function requestJson(
  url,
  { token, fetcher = fetch, allow404 = false } = {},
) {
  const response = await fetcher(url, {
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 404 && allow404) return null;
  if (!response.ok) throw httpResponseError(url, response);
  return response.json();
}

export async function discoverRepository(
  entry,
  options = {},
  onOwnership = () => {},
) {
  if (
    options.publicSourceFiles !== undefined &&
    typeof options.publicSourceFiles !== "boolean"
  )
    throw Error("Public source transport requires explicit Boolean selection");
  if (options.publicSourceFiles && options.publicOnly !== true)
    throw Error("Public source transport requires public-only discovery");
  const prefix = `https://api.github.com/repos/${entry.repository}`;
  const info = await requestJson(prefix, options);
  if (info.archived) return null;
  if (
    options.publicOnly &&
    info.private !== false &&
    info.visibility !== "public"
  )
    return {
      coverageOnly: true,
      opaqueId: createHash("sha256").update(entry.repository).digest("hex"),
      reason: "non-public or unclassified source held",
    };
  const branch = await requestJson(
    `${prefix}/branches/${encodeURIComponent(info.default_branch)}`,
    options,
  );
  const sha = options.revision ?? branch.commit.sha;
  const tree = await requestJson(
    `${prefix}/git/trees/${sha}?recursive=1`,
    options,
  );
  if (tree.truncated) throw new Error(`Truncated tree: ${entry.repository}`);
  const paths = tree.tree
    .filter((p) => p.type === "blob" && !excluded(p.path))
    .map((p) => p.path);
  let publicFile;
  if (options.publicSourceFiles) {
    if (info.private !== false || info.visibility !== "public")
      throw Error(
        "Public source transport requires verified public visibility",
      );
    publicFile = publicSourceFileReader(
      entry.repository,
      sha,
      tree.tree,
      options,
    );
  }
  async function file(path) {
    if (publicFile) return publicFile(path);
    const blob = tree.tree.find((p) => p.path === path)?.sha;
    const value = await requestJson(
      blob
        ? `${prefix}/git/blobs/${blob}`
        : `${prefix}/contents/${path}?ref=${sha}`,
      options,
    );
    return Buffer.from(value.content, "base64").toString("utf8");
  }
  if (!paths.includes("package.json"))
    throw new Error(`Missing root npm manifest: ${entry.repository}`);
  const manifestContent = await file("package.json");
  const root = JSON.parse(manifestContent);
  const workspace = paths.includes("pnpm-workspace.yaml")
    ? YAML.parse(await file("pnpm-workspace.yaml"))
    : {};
  const manifests = [];
  for (const path of activeManifests(paths, root, workspace))
    manifests.push({
      repository: entry.repository,
      path,
      manifest: path === "package.json" ? root : JSON.parse(await file(path)),
    });
  // All active manifests at this immutable public tree are complete. Later
  // metadata failures can retain ownership without qualifying this source.
  if (
    options.publicOnly &&
    info.private === false &&
    /^[a-f0-9]{40}$/.test(sha)
  )
    onOwnership({
      repository: entry.repository,
      sourceSha: sha,
      visibility: "public",
      phase: entry.phase,
      holdReason: entry.holdReason,
      ...(entry.emptyChangeset ? { emptyChangeset: true } : {}),
      manifests,
      workspace,
      paths,
      packageManager: root.packageManager,
      defaultBranch: info.default_branch,
      nonPortable: [],
      nonPortableDetails: [],
      missingChangesets: false,
      lock: null,
      pushWorkflows: [],
      prWorkflows: [],
      prWorkflowRules: [],
      collectionFailure: "source-metadata",
      toolingManifestSha256: createHash("sha256")
        .update(manifestContent)
        .digest("hex"),
      toolingLockSha256: null,
      toolingInputs: [],
    });
  const pushWorkflows = [],
    prWorkflows = [],
    prWorkflowRules = [];
  const workflowDocuments = [];
  if (options.waveEvidence)
    for (const path of paths.filter((p) =>
      /^\.github\/workflows\/[^/]+\.ya?ml$/.test(p),
    ))
      workflowDocuments.push({ path, workflow: YAML.parse(await file(path)) });
  let changedPaths = null;
  if (
    workflowDocuments.some(
      ({ workflow }) =>
        workflow.on?.push?.paths || workflow.on?.push?.["paths-ignore"],
    )
  ) {
    const files = [];
    for (let page = 1; page <= 30; page++) {
      const commit = await requestJson(
        `${prefix}/commits/${sha}?per_page=100&page=${page}`,
        options,
      );
      if (!Array.isArray(commit.files))
        throw Error("Incomplete current commit path coverage");
      files.push(
        ...commit.files.flatMap((f) => [
          f.filename,
          ...(f.previous_filename ? [f.previous_filename] : []),
        ]),
      );
      if (commit.files.length < 100) {
        changedPaths = files;
        break;
      }
    }
  }
  for (const { path, workflow } of workflowDocuments) {
    const triggers = workflow.on;
    const has = (event) =>
      triggers === event ||
      (Array.isArray(triggers) && triggers.includes(event)) ||
      (triggers && Object.hasOwn(triggers, event));
    if (
      has("push") &&
      workflowApplies(triggers.push, info.default_branch, changedPaths) !==
        false
    )
      pushWorkflows.push(path);
    if (has("pull_request")) {
      prWorkflows.push(path);
      prWorkflowRules.push({ path, trigger: triggers.pull_request ?? null });
    }
  }
  let canonicalIntake;
  let artifactProjection;
  if (paths.includes(projectionPath)) {
    const bytes = await file(projectionPath);
    if (Buffer.byteLength(bytes) > 8192)
      throw Error("Oversized artifact projection descriptor");
    artifactProjection = {
      bytes,
      sha256: projectionHash(bytes),
      descriptor: parseProjectionDescriptor(bytes),
      inputs: Object.fromEntries(
        await Promise.all(
          projectionInputs.map(async (p) => [p, await file(p)]),
        ),
      ),
    };
    validateProjectionDescriptor(
      artifactProjection.descriptor,
      artifactProjection.inputs,
    );
  }
  if (paths.includes(intakePolicyPath)) {
    const bytes = await file(intakePolicyPath);
    if (Buffer.byteLength(bytes) > 8192)
      throw Error("Oversized canonical intake policy");
    canonicalIntake = {
      policyBytes: bytes,
      policy: validateIntakePolicy(JSON.parse(bytes), entry.repository),
      sha256: intakeHash(bytes),
    };
  }
  let candidateFiles;
  if (canonicalIntake?.policy.schemaVersion === 2) {
    candidateFiles = {};
    for (const path of candidatePatchPaths(workspace, manifests)) {
      const source = tree.tree.find((p) => p.path === path);
      if (!source || source.type !== "blob" || source.mode !== "100644")
        throw Error("Candidate patch requires a regular immutable source blob");
      const bytes = await file(path);
      if (Buffer.byteLength(bytes) > 4 * 1024 * 1024)
        throw Error("Oversized candidate patch");
      candidateFiles[path] = { bytes, sha256: intakeHash(bytes) };
    }
  }
  const nonPortable = [];
  const nonPortableDetails = [];
  for (const p of manifests)
    for (const section of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      for (const [name, value] of Object.entries(p.manifest[section] ?? {}))
        if (firstParty(name) && /^(?:link:|file:)/.test(value)) {
          const message = `${p.path}:${section}:${name}`;
          nonPortable.push(message);
          nonPortableDetails.push({
            kind: "local-path",
            message,
            path: p.path,
            type: section,
            name,
            range: value,
          });
        }
    }
  for (const [name, value] of Object.entries(workspace.overrides ?? {}))
    if (firstParty(name) && /^(?:link:|file:)/.test(value)) {
      const message = `pnpm-workspace.yaml:overrides:${name}`;
      nonPortable.push(message);
      nonPortableDetails.push({
        kind: "local-path",
        message,
        path: "pnpm-workspace.yaml",
        type: "overrides",
        name,
        range: value,
      });
    }
  const needsChangesets = manifests.some(
    (p) =>
      !p.manifest.private &&
      dependencies(p.manifest, workspace).some(
        (d) => d.type !== "devDependencies",
      ),
  );
  const missingChangesets =
    needsChangesets && !paths.includes(".changeset/config.json");
  const lockContent =
    (options.waveEvidence || options.toolingEvidence) &&
    paths.includes("pnpm-lock.yaml")
      ? await file("pnpm-lock.yaml")
      : null;
  return {
    repository: entry.repository,
    phase: entry.phase,
    ...(entry.emptyChangeset ? { emptyChangeset: true } : {}),
    ...(entry.holdReason ? { holdReason: entry.holdReason } : {}),
    sourceSha: sha,
    ...(canonicalIntake ? { canonicalIntake } : {}),
    ...(candidateFiles ? { candidateFiles } : {}),
    ...(artifactProjection ? { artifactProjection } : {}),
    pushWorkflows,
    prWorkflows,
    prWorkflowRules,
    visibility:
      info.private === false || info.visibility === "public"
        ? "public"
        : "unknown",
    ...(options.waveEvidence || options.toolingEvidence
      ? {
          lock: lockContent ? YAML.parse(lockContent) : null,
        }
      : {}),
    defaultBranch: info.default_branch,
    packageManager: root.packageManager,
    ...(options.toolingEvidence
      ? {
          toolingManifestSha256: createHash("sha256")
            .update(manifestContent)
            .digest("hex"),
          toolingLockSha256: lockContent
            ? createHash("sha256").update(lockContent).digest("hex")
            : null,
          toolingInputs: paths.filter((path) =>
            ["deno.json", "deno.jsonc"].includes(path),
          ),
        }
      : {}),
    manifests,
    workspace,
    nonPortable,
    nonPortableDetails,
    missingChangesets,
    paths: manifests
      .map((p) => p.path)
      .concat(
        paths.includes("pnpm-workspace.yaml") ? ["pnpm-workspace.yaml"] : [],
      ),
  };
}

export function markUnpublishedDependencies(repositories, edges, unpublished) {
  for (const edge of edges) {
    if (!unpublished.includes(edge.name)) continue;
    const repo = repositories.find((r) => r.repository === edge.repository);
    if (!repo || repo.manifests.some((p) => p.manifest.name === edge.name))
      continue;
    const message = `${edge.path}:${edge.type}:${edge.name}: unpublished registry dependency`;
    if (!repo.nonPortable.includes(message)) repo.nonPortable.push(message);
    repo.nonPortableDetails ??= [];
    if (!repo.nonPortableDetails.some((f) => f.message === message))
      repo.nonPortableDetails.push({
        kind: "unpublished-registry",
        message,
        path: edge.path,
        type: edge.type,
        name: edge.name,
        range: edge.range,
      });
  }
}

export async function inventory(entries, options = {}) {
  const repositories = [];
  const coverage = [];
  for (const entry of entries) {
    let repo, ownership;
    try {
      repo = await discoverRepository(entry, options, (value) => {
        ownership = value;
      });
    } catch (error) {
      if (!options.publicOnly) throw error;
      if (ownership) repositories.push(ownership);
      coverage.push({
        ...(ownership
          ? {
              scope: "dependency-chain",
              repository: ownership.repository,
              sourceSha: ownership.sourceSha,
            }
          : {}),
        opaqueId: createHash("sha256").update(entry.repository).digest("hex"),
        reason: ownership
          ? "source metadata unavailable; ownership verified"
          : "source unavailable; held",
      });
      continue;
    }
    if (repo?.coverageOnly)
      coverage.push({ opaqueId: repo.opaqueId, reason: repo.reason });
    else if (repo) {
      options.progress?.(repo.repository);
      repositories.push(repo);
    }
  }
  const packages = repositories
    .flatMap((r) => r.manifests)
    .filter((p) => firstParty(p.manifest.name) && !p.manifest.private)
    .map((p) => ({ ...p, name: p.manifest.name }));
  const owners = new Map();
  for (const p of packages) {
    if (owners.has(p.name))
      throw new Error(`Duplicate package owner: ${p.name}`);
    owners.set(p.name, p.repository);
  }
  const edges = repositories.flatMap((r) =>
    r.manifests.flatMap((p) =>
      dependencies(p.manifest, r.workspace).map((d) => ({
        ...d,
        repository: r.repository,
        path: p.path,
        consumer: p.manifest.name,
      })),
    ),
  );
  const names = new Set([...owners.keys(), ...edges.map((d) => d.name)]);
  // Overrides may introduce a first-party dependency absent from manifests.
  for (const r of repositories)
    for (const source of [
      r.workspace.overrides,
      r.workspace.catalog,
      ...Object.values(r.workspace.catalogs ?? {}),
      ...r.manifests.map((p) => p.manifest.pnpm?.overrides),
    ]) {
      for (const selector of Object.keys(source ?? {}))
        for (const name of selector.match(
          /@(?:lapismd|lapis-notes)\/[a-zA-Z0-9._-]+/g,
        ) ?? [])
          names.add(name);
    }
  const registry = new Map();
  for (const name of names) {
    const data = await requestJson(
      `https://registry.npmjs.org/${encodeURIComponent(name)}`,
      { fetcher: options.fetcher, allow404: true },
    );
    if (data) registry.set(name, data);
  }
  // Discover first-party prerequisites from published metadata as well.
  for (const [name, data] of registry)
    for (const m of Object.values(data.versions ?? {})) {
      for (const dep of Object.keys({
        ...m.dependencies,
        ...m.peerDependencies,
      })) {
        if (!firstParty(dep) || names.has(dep)) continue;
        names.add(dep);
        const nested = await requestJson(
          `https://registry.npmjs.org/${encodeURIComponent(dep)}`,
          { fetcher: options.fetcher, allow404: true },
        );
        if (nested) registry.set(dep, nested);
      }
    }
  const unpublished = [...names].filter((n) => !registry.has(n)).sort();
  markUnpublishedDependencies(repositories, edges, unpublished);
  let publicationEvidence;
  let channelPolicySha256;
  if (options.waveEvidence) {
    const { channelPolicyDigest } = await import("./channels.mjs");
    channelPolicySha256 = channelPolicyDigest();
    const { observePublications } = await import("./publications.mjs");
    publicationEvidence = await observePublications(
      packages,
      registry,
      repositories,
      entries,
      options,
    );
  }
  return {
    schemaVersion: 1,
    coverage,
    ...(options.waveEvidence
      ? {
          channelPolicySha256,
          stableCandidates: Object.fromEntries(
            [...registry].map(([name, data]) => [name, stableVersions(data)]),
          ),
          publicationCoverage: {
            schemaVersion: 1,
            ...publicationEvidence.counts,
          },
          registry: Object.fromEntries(
            [
              ...new Set([...registry.keys(), ...packages.map((p) => p.name)]),
            ].map((name) => {
              const data = registry.get(name) ?? {};
              const observed = new Set(
                [
                  ...stableVersions(data),
                  ...packages
                    .filter((p) => p.name === name)
                    .map((p) => p.manifest.version),
                  data["dist-tags"]?.latest,
                  data["dist-tags"]?.next,
                  ...(options.publicationVersions?.[name] ?? []).slice(0, 16),
                ].filter((version) => semver.valid(version)),
              );
              return [
                name,
                Object.fromEntries(
                  [...observed].map((version) => {
                    const metadata = data.versions?.[version] ?? {};
                    const publication = publicationEvidence.observations.get(
                      `${name}@${version}`,
                    );
                    return [
                      version,
                      {
                        dependencies: metadata.dependencies,
                        optionalDependencies: metadata.optionalDependencies,
                        peerDependencies: metadata.peerDependencies,
                        peerDependenciesMeta: metadata.peerDependenciesMeta,
                        gitHead: metadata.gitHead,
                        deprecated: metadata.deprecated,
                        integrity: metadata.dist?.integrity,
                        publishedAt: data.time?.[version],
                        ...(publication ? { publication } : {}),
                      },
                    ];
                  }),
                ),
              ];
            }),
          ),
        }
      : {}),
    excludedPackages: options.excludedPackages ?? [],
    repositories,
    packages,
    edges,
    cycles: runtimeCycles(packages),
    available: availableVersions(registry),
    unpublished,
  };
}

export async function loadAllowlist(
  url = new URL("../config/repositories.json", import.meta.url),
) {
  const data = await loadPolicy(url);
  if (data.schemaVersion !== 1 || !Array.isArray(data.repositories))
    throw new Error("Unsupported repository allowlist");
  const seen = new Set();
  for (const entry of data.repositories) {
    if (
      !/^(?:lapismd|stevejuma)\/[\w.-]+$/.test(entry.repository) ||
      seen.has(entry.repository) ||
      !["pilot", "full"].includes(entry.phase) ||
      (entry.holdReason !== undefined &&
        (typeof entry.holdReason !== "string" || !entry.holdReason.trim()))
    )
      throw new Error("Invalid or duplicate repository entry");
    seen.add(entry.repository);
  }
  return data.repositories;
}

export async function loadPolicy(
  url = new URL("../config/repositories.json", import.meta.url),
) {
  const data = JSON.parse(await readFile(url, "utf8"));
  if (
    data.excludedPackages !== undefined &&
    (!Array.isArray(data.excludedPackages) ||
      data.excludedPackages.some((name) => !firstParty(name)))
  )
    throw Error("Invalid excluded package policy");
  monitoringRepositories(data);
  return data;
}
