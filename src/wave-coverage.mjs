const names = (value) =>
  new Set(
    (JSON.stringify(value) ?? "").match(
      /@(?:lapismd|lapis-notes)\/[A-Za-z0-9._-]+/g,
    ) ?? [],
  );

/** Only a collector's complete, current public ownership can bound a gap. */
export function sourceCoverage(graph) {
  const all = graph.repositories.map((r) => r.repository);
  const affected = new Set();
  const gaps = (graph.coverage ?? []).map((gap) => {
    const source = graph.repositories.find(
      (r) => r.repository === gap.repository,
    );
    const scoped =
      gap.scope === "dependency-chain" &&
      source?.visibility === "public" &&
      source.collectionFailure === "source-metadata" &&
      source.sourceSha === gap.sourceSha &&
      /^[a-f0-9]{40}$/.test(source.sourceSha) &&
      Array.isArray(source.manifests) &&
      source.manifests.length > 0;
    const impacted = new Set(scoped ? [source.repository] : all);
    if (scoped) {
      const blocked = new Set(
        graph.packages
          .filter((p) => p.repository === source.repository)
          .map((p) => p.name),
      );
      let changed = true;
      while (changed) {
        changed = false;
        const add = (name) => {
          if (!blocked.has(name)) {
            blocked.add(name);
            changed = true;
          }
        };
        for (const [name, versions] of Object.entries(graph.registry ?? {}))
          if (
            [
              ...names(
                Object.values(versions).map((m) => [
                  m.dependencies,
                  m.optionalDependencies,
                  m.peerDependencies,
                ]),
              ),
            ].some((n) => blocked.has(n))
          )
            add(name);
        for (const repo of graph.repositories) {
          if (
            !impacted.has(repo.repository) &&
            [...names([repo.manifests, repo.workspace])].some((n) =>
              blocked.has(n),
            )
          ) {
            impacted.add(repo.repository);
            changed = true;
          }
          if (impacted.has(repo.repository))
            for (const p of graph.packages.filter(
              (p) => p.repository === repo.repository,
            ))
              add(p.name);
        }
      }
    }
    for (const repo of impacted) affected.add(repo);
    return {
      opaqueId: gap.opaqueId,
      reason: scoped
        ? "source metadata unavailable; ownership verified"
        : gap.reason,
      scope: scoped ? "dependency-chain" : "global",
      ...(scoped
        ? { repository: source.repository, sourceSha: source.sourceSha }
        : {}),
      affectedRepositories: [...impacted].sort(),
    };
  });
  return { gaps, affected };
}
