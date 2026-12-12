const sha = (v) => /^[a-f0-9]{40}$/.test(v ?? "");
const repository = (v) => /^(?:lapismd|stevejuma)\/[\w.-]+$/.test(v ?? "");
function category(attention) {
  if (attention.code === "operator-admission") return "operator-action";
  if (attention.category === "publication") return "upstream-blocked";
  if (
    /coordinated compatibility|manual compatibility|breaking upgrade/i.test(
      attention.detail ?? "",
    )
  )
    return "migration-required";
  return attention.category ?? "unclassified";
}
/** Read-only projection: duplicate workflow/aggregate failures do not become
 * additional candidates, and current main qualification is never inferred from PRs.
 */
export function queueHealth(graph) {
  const candidates = new Map(),
    blockers = new Map(),
    main = [];
  for (const repo of graph.repositories ?? []) {
    if (!repository(repo.repository) || !sha(repo.sourceSha)) continue;
    const node = graph.waveAdmission?.nodes?.find(
      (n) => n.repository === repo.repository && n.sourceSha === repo.sourceSha,
    );
    main.push({
      repository: repo.repository,
      head: repo.sourceSha,
      state: node?.acceptance?.state ?? "unknown",
    });
    for (const pr of repo.evidence?.prs ?? []) {
      if (
        !Number.isSafeInteger(pr.number) ||
        pr.number < 1 ||
        !sha(pr.head?.sha)
      )
        continue;
      const key = `${repo.repository}:${pr.number}:${pr.head.sha}`;
      candidates.set(key, {
        repository: repo.repository,
        number: pr.number,
        head: pr.head.sha,
        url: `https://github.com/${repo.repository}/pull/${pr.number}`,
        state: pr.qualification?.state ?? "unknown",
        sourceCurrent: pr.basedOnCurrentSource === true,
      });
    }
    for (const attention of node?.attention ?? []) {
      const key = [
        repo.repository,
        repo.sourceSha,
        attention.code,
        attention.package ?? "",
        attention.path ?? "",
        attention.detail ?? "",
      ].join("\0");
      blockers.set(key, {
        repository: repo.repository,
        sourceSha: repo.sourceSha,
        category: category(attention),
        code: attention.code,
        summary: attention.summary,
        detail: attention.detail,
        remediation: attention.remediation,
        retry:
          "Refresh after the named source, publication, access or policy input changes; unchanged failures do not qualify for an automatic rerun.",
      });
    }
    if (node?.recovery?.failureKind === "app-access")
      blockers.set(`${repo.repository}:app-access`, {
        repository: repo.repository,
        sourceSha: repo.sourceSha,
        category: "operator-action",
        code: "app-access",
        summary: "GitHub App repository access requires verification",
        remediation:
          "Verify the intended App installation and selected repository, then run one scoped read-only readiness probe.",
        retry: "Do not retry unchanged App installation failures.",
      });
  }
  const list = [...candidates.values()];
  return {
    schemaVersion: 1,
    observedAt: graph.waveAdmission?.observedAt ?? null,
    counts: {
      candidates: list.length,
      failedCandidates: list.filter((p) => p.state === "failed").length,
      blockedCauses: blockers.size,
      failedMain: main.filter((r) => r.state === "failed").length,
    },
    main,
    candidates: list,
    blockers: [...blockers.values()],
    scope:
      "Current dependency PR heads and source-qualified wave evidence only; historical runs and unrelated PRs are not counted. Unknown coverage remains unknown.",
  };
}
