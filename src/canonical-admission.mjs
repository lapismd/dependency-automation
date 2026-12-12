import { candidateGraphHold } from "./candidate-graph.mjs";
import { isDeepStrictEqual } from "node:util";
import semver from "semver";
import {
  developmentIntakeFacts,
  intakeHash,
  intakePolicyPath,
  validateIntakePolicy,
} from "./canonical-intake.mjs";
import { workspaceIntakeFacts } from "./canonical-workspace.mjs";
import { workspacePinMayAdvance } from "./canonical-workspace-overrides.mjs";
import { channelProjection } from "./channels.mjs";

function workspacePreparationSupported(repo, node, graph, policy) {
  const channels = channelProjection(graph);
  const manifests = new Map(
    repo.manifests.map((entry) => [entry.path, entry.manifest]),
  );
  const facts = workspaceIntakeFacts(policy, {
    "pnpm-workspace.yaml": JSON.stringify(repo.workspace),
    "pnpm-lock.yaml": JSON.stringify(repo.lock),
    ...Object.fromEntries(
      policy.manifests.map((path) => [
        path,
        JSON.stringify(manifests.get(path)),
      ]),
    ),
  });
  for (const overrides of [
    repo.workspace.overrides,
    ...[...manifests.values()].map((m) => m.pnpm?.overrides),
  ])
    for (const [selector, range] of Object.entries(overrides ?? {}))
      for (const name of policy.dependencies)
        if (
          selector.includes(name) &&
          (selector !== name ||
            !semver.validRange(range) ||
            (node.updates.some(
              (update) =>
                update.name === name && !semver.satisfies(update.target, range),
            ) &&
              !(
                overrides === repo.workspace.overrides &&
                workspacePinMayAdvance(facts, name, range, node.updates)
              )))
        )
          return false;
  if (policy.manifests.some((path) => !manifests.has(path))) return false;
  for (const [path, manifest] of manifests)
    for (const type of [
      "dependencies",
      "devDependencies",
      "optionalDependencies",
      "peerDependencies",
    ])
      if (
        !policy.manifests.includes(path) &&
        policy.dependencies.some((name) =>
          Object.hasOwn(manifest[type] ?? {}, name),
        )
      )
        return false;
  return (
    node.updates.length > 0 &&
    node.updates.every((update) => {
      const fact = facts.manifests[update.path]?.[update.type]?.[update.name];
      return (
        fact &&
        update.repository === repo.repository &&
        update.compatibility === "compatible" &&
        semver.valid(update.target) &&
        !semver.prerelease(update.target) &&
        update.current ===
          (fact.version ?? semver.minVersion(fact.range)?.version) &&
        semver.gte(update.target, update.current) &&
        [null, "patch"].includes(semver.diff(update.current, update.target)) &&
        semver.satisfies(update.target, update.targetRange) &&
        channels.versions(update).includes(update.target) &&
        /^sha512-[A-Za-z0-9+/]{86}==$/.test(
          graph.registry?.[update.name]?.[update.target]?.integrity ?? "",
        )
      );
    })
  );
}

/** The complete bounded source capability applies before any writer admission. */
function canonicalPreparationSupported(repo, node, graph) {
  try {
    const evidence = repo.canonicalIntake;
    if (
      !/^[a-f0-9]{40}$/.test(repo.sourceSha ?? "") ||
      node.sourceSha !== repo.sourceSha ||
      node.repository !== repo.repository ||
      !node.updates.length ||
      typeof evidence?.policyBytes !== "string" ||
      Buffer.byteLength(evidence.policyBytes) > 8192 ||
      intakeHash(evidence.policyBytes) !== evidence.sha256 ||
      !isDeepStrictEqual(JSON.parse(evidence.policyBytes), evidence.policy)
    )
      return false;
    const policy = validateIntakePolicy(evidence.policy, repo.repository);
    if (policy.schemaVersion === 2)
      return workspacePreparationSupported(repo, node, graph, policy);
    if (node.updates.length !== 1) return false;
    const update = node.updates[0],
      name = policy.dependency;
    if (
      update.name !== name ||
      update.repository !== repo.repository ||
      update.path !== "package.json" ||
      update.type !== "devDependencies" ||
      update.compatibility !== "compatible" ||
      update.releaseIntent !== null ||
      update.updateType !== "patch" ||
      !semver.gt(update.target, update.current) ||
      semver.diff(update.current, update.target) !== "patch" ||
      update.targetRange !== update.target ||
      !(graph.available[name] ?? []).includes(update.target) ||
      !/^sha512-[A-Za-z0-9+/]{86}==$/.test(
        graph.registry?.[name]?.[update.target]?.integrity ?? "",
      )
    )
      return false;
    const manifest = repo.manifests.find(
      (p) => p.path === "package.json",
    )?.manifest;
    const facts = developmentIntakeFacts(name, {
      manifest,
      workspace: repo.workspace,
      lock: repo.lock,
    });
    if (facts.version !== update.current) return false;
    // A global override must not quietly move an active runtime or another dev importer.
    for (const { path, manifest: entry } of repo.manifests) {
      if (
        entry.dependencies?.[name] ||
        entry.optionalDependencies?.[name] ||
        (path !== "package.json" && entry.devDependencies?.[name]) ||
        Object.keys(entry.pnpm?.overrides ?? {}).some((key) =>
          key.includes(name),
        )
      )
        return false;
      const peer = entry.peerDependencies?.[name];
      if (
        peer &&
        (!semver.validRange(peer) ||
          !semver.satisfies(update.current, peer) ||
          !semver.satisfies(update.target, peer))
      )
        return false;
    }
    if (
      Object.keys(repo.workspace.overrides ?? {}).some(
        (key) => key !== name && key.includes(name),
      ) ||
      Object.hasOwn(repo.workspace.catalog ?? {}, name) ||
      Object.values(repo.workspace.catalogs ?? {}).some((catalog) =>
        Object.hasOwn(catalog, name),
      )
    )
      return false;
    return true;
  } catch {
    // Unknown, stale or malformed source data grants no independent admission.
    return false;
  }
}

export function canonicalPreparationHold(repo, node, graph, update = null) {
  if (
    !node.updates.length ||
    (!Object.hasOwn(repo, "canonicalIntake") &&
      !repo.paths?.includes(intakePolicyPath))
  )
    return null;
  try {
    const policy = validateIntakePolicy(
      repo.canonicalIntake?.policy,
      repo.repository,
    );
    if (policy.schemaVersion === 2) {
      const scoped = update
        ? node.updates.filter((u) => u.name === update.name)
        : node.updates;
      if (
        canonicalPreparationSupported(repo, { ...node, updates: scoped }, graph)
      )
        return candidateGraphHold(repo, scoped, graph);
    } else if (canonicalPreparationSupported(repo, node, graph)) return null;
  } catch {
    // Invalid or stale source policy grants no partial preparation authority.
  }
  return "source-owned canonical preparation does not support this update set";
}

/** Explain an already denied edge. Presentation only; never used for admission. */
export function canonicalPreparationAttention(repo, node, update, graph) {
  const coordinates = `${update.name} ${update.current} → ${update.target} in ${update.path} (${update.type})`;
  const result = (summary, reason, remediation) => ({
    kind: "source-preparation",
    name: update.name,
    path: update.path,
    summary,
    detail: `${coordinates}. ${reason}`,
    remediation,
  });
  try {
    const evidence = repo.canonicalIntake;
    if (
      !/^[a-f0-9]{40}$/.test(repo.sourceSha ?? "") ||
      node.sourceSha !== repo.sourceSha ||
      node.repository !== repo.repository ||
      typeof evidence?.policyBytes !== "string" ||
      Buffer.byteLength(evidence.policyBytes) > 8192 ||
      intakeHash(evidence.policyBytes) !== evidence.sha256 ||
      !isDeepStrictEqual(JSON.parse(evidence.policyBytes), evidence.policy)
    )
      throw Error("unverified source policy");
    const policy = validateIntakePolicy(evidence.policy, repo.repository);
    if (policy.schemaVersion === 2 && graph) {
      const detail = candidateGraphHold(
        repo,
        node.updates.filter((u) => u.name === update.name),
        graph,
      );
      if (detail)
        return result(
          `${update.name} requires resolved-graph compatibility review`,
          detail,
          `Qualify a coordinated dependency cohort in ${repo.repository} or retain compatible published versions. Retry only after source or published prerequisite evidence changes; consumer graph guards remain required.`,
        );
    }
    const dependencies = policy.dependencies ?? [policy.dependency];
    const manifests = policy.manifests ?? ["package.json"];
    const outside = !dependencies.includes(update.name);
    const unsupportedPath = !manifests.includes(update.path);
    const breaking =
      update.compatibility !== "compatible" ||
      ![null, "patch"].includes(semver.diff(update.current, update.target));
    const scope = outside
      ? `The source policy only allows ${dependencies.join(", ")}; ${update.name} is not included.`
      : unsupportedPath
        ? `The source policy does not include ${update.path}.`
        : policy.schemaVersion === 1
          ? "The source policy only supports one exact root development-dependency patch with its matching override and lockfile."
          : "The complete policy-selected update cohort did not pass source manifest, override, lockfile, channel or registry-integrity validation.";
    const reason = `${scope}${breaking ? " This version change also exceeds the automatic patch-only preparation boundary and requires compatibility review." : ""}`;
    const next =
      outside || unsupportedPath
        ? `In ${repo.repository}, prepare a reviewed PR to extend ${intakePolicyPath} and its source-owned preparation checks/spec coverage for ${update.name}${unsupportedPath ? ` in ${update.path}` : ""} before retrying automation.`
        : breaking
          ? `Prepare a reviewed manual upgrade PR in ${repo.repository} for ${update.path} and pnpm-lock.yaml, including compatibility and source specification checks; the patch-only updater cannot prepare this version change.`
          : `In ${repo.repository}, check ${intakePolicyPath}, the selected manifests, pnpm-workspace.yaml and pnpm-lock.yaml against the reported source revision. Prepare a reviewed repair PR for inconsistent source facts, or inspect coordinator channel/integrity evidence if source facts agree; then rerun the coordinator.`;
    return result(
      outside
        ? `${update.name} is outside automatic preparation`
        : unsupportedPath
          ? `${update.path} is outside automatic preparation`
          : breaking
            ? `${update.name} requires a manual compatibility upgrade`
            : `${update.name} failed source preparation validation`,
      reason,
      `${next}${breaking && (outside || unsupportedPath) ? " Review this version change manually as well; adding it to the policy alone cannot authorize a breaking upgrade." : ""}`,
    );
  } catch {
    return result(
      `${update.name}: preparation policy could not be verified`,
      "The collected source policy is missing, invalid, stale or does not match its recorded digest; its supported scope cannot be trusted.",
      `Recollect ${repo.repository} at its current default-branch revision. If the same hold remains, repair ${intakePolicyPath} and its collected policy evidence in a reviewed PR before retrying automation.`,
    );
  }
}

/** A complete schema2 cohort may isolate one selected edge from unrelated evidence. */
export function canonicalWorkspaceUpdate(repo, node, graph, update) {
  try {
    const policy = validateIntakePolicy(
      repo.canonicalIntake?.policy,
      repo.repository,
    );
    if (policy.schemaVersion !== 2 || !update) return false;
    const scoped = node.updates.filter(
      (candidate) =>
        policy.dependencies.includes(candidate.name) &&
        policy.manifests.includes(candidate.path) &&
        candidate.name === update.name &&
        candidate.compatibility === "compatible" &&
        semver.valid(candidate.current) &&
        semver.valid(candidate.target) &&
        !semver.prerelease(candidate.target) &&
        [null, "patch"].includes(
          semver.diff(candidate.current, candidate.target),
        ),
    );
    return (
      scoped.some(
        (candidate) =>
          candidate.repository === update.repository &&
          candidate.path === update.path &&
          candidate.type === update.type &&
          candidate.name === update.name,
      ) &&
      canonicalPreparationSupported(
        repo,
        { ...node, updates: scoped },
        graph,
      ) &&
      !candidateGraphHold(repo, scoped, graph)
    );
  } catch {
    return false;
  }
}

/** Only the existing single-development source profile can separate a wait. */
export function canonicalDevelopmentUpdate(repo, node, graph) {
  try {
    return (
      node.acceptance.state === "qualified" &&
      repo.canonicalIntake?.policy?.schemaVersion === 1 &&
      node.holds.length === 0 &&
      !node.waits.some((wait) => wait.package === node.updates[0]?.name) &&
      canonicalPreparationSupported(repo, node, graph)
    );
  } catch {
    return false;
  }
}
