import { isDeepStrictEqual as equal } from "node:util";
import semver from "semver";

/** A known failed, bot-owned manifest-only PR is observed work, not an empty
 * or unknown writer outcome. This grants regeneration evidence, never CI or
 * merge qualification. The caller retains branch/author/channel checks.
 */
export function observedManifestPreparation(
  repo,
  pr,
  operation,
  target,
  current,
  expectedRange,
) {
  if (
    operation.targets.length !== 1 ||
    operation.sourceSha !== repo.sourceSha ||
    !/^\d+$/.test(operation.runId ?? "") ||
    target.type === "peerDependencies" ||
    !semver.valid(current) ||
    !semver.valid(target.target) ||
    !semver.gt(target.target, current) ||
    semver.diff(current, target.target) !== "patch" ||
    !pr.basedOnCurrentSource ||
    pr.qualification?.state !== "failed" ||
    !equal(pr.changedPaths, [target.path]) ||
    !equal(pr.candidate?.workspace, repo.workspace) ||
    !equal(pr.candidate?.lock, repo.lock) ||
    !equal(pr.candidate?.canonicalIntake, repo.canonicalIntake)
  )
    return false;
  const expected = structuredClone(repo.manifests);
  const manifest = expected.find(
    (entry) => entry.path === target.path,
  )?.manifest;
  if (!Object.hasOwn(manifest?.[target.type] ?? {}, target.name)) return false;
  manifest[target.type][target.name] = expectedRange;
  const ordered = (entries) =>
    [...entries].sort((a, b) => a.path.localeCompare(b.path));
  return (
    Array.isArray(pr.candidate?.manifests) &&
    equal(ordered(expected), ordered(pr.candidate.manifests))
  );
}
