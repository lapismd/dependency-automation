import semver from "semver";

const firstParty = (name) => /^@(?:lapismd|lapis-notes)\//.test(name);
const sections = ["dependencies", "optionalDependencies", "peerDependencies"];

/** Early rejection only. The actual resolved candidate still needs independent
 * closure, immutable metadata, integrity, frozen-install and functional checks.
 */
export function candidateGraphHold(repo, updates, graph) {
  const locked = new Map();
  for (const key of Object.keys(repo.lock?.packages ?? {})) {
    const at = key.lastIndexOf("@");
    const name = key.slice(0, at),
      version = key.slice(at + 1);
    if (firstParty(name) && semver.valid(version)) {
      if (!locked.has(name)) locked.set(name, new Set());
      locked.get(name).add(version);
    }
  }
  for (const update of updates) {
    const metadata = graph.registry?.[update.name]?.[update.target];
    if (!metadata || typeof metadata !== "object")
      return `${update.name}@${update.target}: prerequisite metadata unavailable`;
    for (const type of sections) {
      const entries = metadata[type] ?? {};
      if (typeof entries !== "object" || Array.isArray(entries))
        return `${update.name}@${update.target}: malformed ${type} evidence`;
      for (const [name, range] of Object.entries(entries)) {
        if (!firstParty(name)) continue;
        const versions = new Set(locked.get(name) ?? []);
        for (const selected of updates)
          if (selected.name === name && semver.valid(selected.target))
            versions.add(selected.target);
        if (
          !semver.validRange(range) ||
          ![...versions].some((v) => semver.satisfies(v, range))
        )
          return `${update.name}@${update.target} introduces ${type} ${name}@${range}; retained versions: ${[...versions].sort().join(", ") || "none"}. Requires coordinated compatibility qualification`;
        // A globally present identity cannot authorize a new runtime edge.
        if (type === "peerDependencies") continue;
        const prefix = `${update.name}@${update.current}`;
        const owners = Object.entries(repo.lock?.snapshots ?? {}).filter(
          ([key]) => key === prefix || key.startsWith(prefix + "("),
        );
        if (owners.length && owners.some(([, row]) => !row[type]?.[name]))
          return `${update.name}@${update.target} introduces ${type} edge ${name}@${range}; requires source-owned graph qualification`;
      }
    }
  }
  return null;
}
