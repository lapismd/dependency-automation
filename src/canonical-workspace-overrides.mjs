import semver from "semver";

export function workspacePinMayAdvance(facts, name, pin, updates) {
  const versions = new Set(
    Object.values(facts.manifests).flatMap((manifest) =>
      Object.values(manifest).flatMap((group) =>
        group[name]?.version ? [group[name].version] : [],
      ),
    ),
  );
  const selected = updates.filter((update) => update.name === name);
  const target = selected[0]?.target;
  return (
    !!semver.valid(pin) &&
    versions.size === 1 &&
    versions.has(pin) &&
    selected.length > 0 &&
    !!semver.valid(target) &&
    !semver.prerelease(target) &&
    semver.gt(target, pin) &&
    semver.diff(pin, target) === "patch" &&
    selected.every(
      (update) =>
        update.current === pin &&
        update.target === target &&
        update.compatibility === "compatible",
    )
  );
}

/** Normalize only an exact pin shared by every selected registry edge.
 * Admission and patch compatibility bind those same facts before comparison.
 */
export function stripWorkspaceOverrides(workspace, policy, facts) {
  const copy = structuredClone(workspace);
  for (const name of policy.dependencies) {
    const versions = new Set(
      Object.values(facts.manifests).flatMap((manifest) =>
        Object.values(manifest).flatMap((group) =>
          group[name]?.version ? [group[name].version] : [],
        ),
      ),
    );
    if (versions.size === 1 && versions.has(copy.overrides?.[name]))
      copy.overrides[name] = "<intake-pin>";
  }
  return copy;
}
