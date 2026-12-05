import { createHash } from "node:crypto";

export const admissionPolicyUrl =
  "https://autocraft.lapis.md/api/automation/policy";
const object = (value, keys) => {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== keys.length ||
    Object.keys(value).some((key) => !keys.includes(key))
  )
    throw Error("Invalid database admission policy fields");
  return value;
};
const packages = (value) => {
  if (
    !Array.isArray(value) ||
    value.length > 128 ||
    new Set(value).size !== value.length ||
    value.some(
      (v) =>
        typeof v !== "string" ||
        v.length > 150 ||
        !/^@(?:lapismd|lapis-notes)\/[a-z0-9][a-z0-9._-]*$/.test(v),
    )
  )
    throw Error("Invalid database admission packages");
  return [...value].sort();
};
export function parseOperatorPolicy(value) {
  const p = object(value, [
    "enabled",
    "packageMode",
    "packages",
    "excludedPackages",
    "autoMerge",
    "reason",
  ]);
  if (
    typeof p.enabled !== "boolean" ||
    typeof p.autoMerge !== "boolean" ||
    !["all", "selected"].includes(p.packageMode) ||
    typeof p.reason !== "string" ||
    p.reason.length > 240 ||
    (!p.enabled && !p.reason.trim())
  )
    throw Error("Invalid database admission policy");
  const selected = packages(p.packages),
    excluded = packages(p.excludedPackages);
  if (
    (p.packageMode === "selected" && !selected.length) ||
    (p.packageMode === "all" && selected.length)
  )
    throw Error("Invalid selected package scope");
  return {
    enabled: p.enabled,
    packageMode: p.packageMode,
    packages: selected,
    excludedPackages: excluded,
    autoMerge: p.autoMerge,
    reason: p.reason.trim(),
  };
}
export function parseAdmissionPolicy(
  value,
  { now = Date.now(), freshness = true } = {},
) {
  object(value, [
    "schemaVersion",
    "revision",
    "document",
    "digest",
    "updatedAt",
    "issuedAt",
    "expiresAt",
  ]);
  if (
    value.schemaVersion !== 1 ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 0 ||
    !/^[a-f0-9]{64}$/.test(value.digest ?? "")
  )
    throw Error("Invalid database admission revision");
  object(value.document, ["defaults", "overrides"]);
  const raw = value.document.overrides;
  if (
    !raw ||
    typeof raw !== "object" ||
    Array.isArray(raw) ||
    Object.keys(raw).length > 500
  )
    throw Error("Invalid database admission overrides");
  const overrides = {};
  for (const [repo, policy] of Object.entries(raw).sort()) {
    if (!/^lapismd\/[a-zA-Z0-9_.-]{1,100}$/.test(repo) || repo.includes(".."))
      throw Error("Invalid database repository");
    overrides[repo] = parseOperatorPolicy(policy);
  }
  const document = {
    defaults: parseOperatorPolicy(value.document.defaults),
    overrides,
  };
  const bound = { schemaVersion: 1, revision: value.revision, document };
  const digest = createHash("sha256")
    .update(JSON.stringify(bound))
    .digest("hex");
  const issued = Date.parse(value.issuedAt),
    expires = Date.parse(value.expiresAt);
  if (
    digest !== value.digest ||
    !Number.isFinite(Date.parse(value.updatedAt)) ||
    !Number.isFinite(issued) ||
    !Number.isFinite(expires) ||
    expires <= issued ||
    expires - issued > 300_000 ||
    (freshness &&
      (issued > now + 30_000 || expires <= now || now - issued > 300_000))
  )
    throw Error("Stale or inconsistent database admission policy");
  return {
    ...bound,
    digest,
    updatedAt: value.updatedAt,
    issuedAt: value.issuedAt,
    expiresAt: value.expiresAt,
  };
}
export function effectiveOperatorPolicy(graph, repository) {
  if (!repository.startsWith("lapismd/") || !graph.admissionPolicy) return null;
  if (graph.admissionPolicy.unavailable)
    throw Error("Database admission policy is unavailable");
  const p = parseAdmissionPolicy(graph.admissionPolicy, { freshness: false });
  return p.document.overrides[repository] ?? p.document.defaults;
}
export const operatorAllows = (policy, name) =>
  !policy ||
  (policy.enabled &&
    !policy.excludedPackages.includes(name) &&
    (policy.packageMode === "all" || policy.packages.includes(name)));
export function operatorAdmissionHold(graph, repository, name) {
  try {
    const p = effectiveOperatorPolicy(graph, repository);
    if (p && !p.enabled)
      return `Automation paused by operator policy: ${p.reason}`;
    if (name && !operatorAllows(p, name))
      return "Package excluded by operator admission policy";
    return null;
  } catch {
    return "Database admission policy is unavailable or invalid; new writes are paused";
  }
}
export function sourceReadiness(graph) {
  return graph.repositories
    .filter(
      (r) =>
        r.visibility === "public" &&
        /^lapismd\//.test(r.repository) &&
        /^[a-f0-9]{40}$/.test(r.sourceSha ?? ""),
    )
    .map((repo) => {
      const owned = new Set(
        graph.packages
          .filter((p) => p.repository === repo.repository)
          .map((p) => p.name),
      );
      const names = [
        ...new Set(
          graph.edges
            .filter(
              (e) => e.repository === repo.repository && !owned.has(e.name),
            )
            .map((e) => e.name),
        ),
      ].sort();
      const p = repo.canonicalIntake?.policy;
      const supported = p
        ? (p.dependencies ?? [p.dependency]).filter((name) => {
            const edges = graph.edges.filter(
              (e) => e.repository === repo.repository && e.name === name,
            );
            return (
              names.includes(name) &&
              edges.length &&
              edges.every((e) =>
                p.schemaVersion === 2
                  ? p.manifests.includes(e.path)
                  : e.path === "package.json" && e.type === "devDependencies",
              )
            );
          })
        : names;
      const node = graph.waveAdmission?.nodes.find(
        (n) => n.repository === repo.repository,
      );
      const qualification = node?.acceptance?.state;
      const auditHold =
        graph.advisoryPreflight?.allowed === false
          ? graph.advisoryPreflight.coverage === "unavailable"
            ? "Coordinator dependency audit is unavailable; new writes remain paused."
            : "Coordinator dependency audit blocks writes; resolve its published-fix findings before reconciling."
          : null;
      return {
        repository: repo.repository,
        sourceSha: repo.sourceSha,
        packages: names,
        supportedPackages: [...new Set(supported)].sort(),
        profile: p
          ? p.schemaVersion === 2
            ? "workspace"
            : p.schemaVersion === 1
              ? "development"
              : "invalid"
          : "standard",
        qualification: ["qualified", "pending", "failed"].includes(
          qualification,
        )
          ? qualification
          : "unknown",
        holds: [...(auditHold ? [auditHold] : []), ...(node?.holds ?? [])]
          .slice(0, 5)
          .map((s) => String(s).slice(0, 500)),
      };
    });
}
