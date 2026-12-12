import { intakeHash } from "./canonical-intake.mjs";

export function candidatePatchPaths(workspace, manifests) {
  const paths = [
    ...new Set([
      ...Object.values(workspace?.patchedDependencies ?? {}),
      ...manifests.flatMap(({ manifest }) =>
        Object.values(manifest.pnpm?.patchedDependencies ?? {}),
      ),
    ]),
  ].sort();
  if (
    paths.length > 8 ||
    paths.some(
      (p) =>
        typeof p !== "string" ||
        !/^patches\/[a-zA-Z0-9@+._/-]+\.patch$/.test(p) ||
        p.split("/").some((s) => s === "." || s === ".."),
    )
  )
    throw Error("Unsupported candidate patch inputs");
  return paths;
}
export function verifyCandidatePatches(repo) {
  const paths = candidatePatchPaths(repo.workspace, repo.manifests);
  const files = repo.candidateFiles ?? {};
  if (Object.keys(files).length !== paths.length)
    throw Error("Candidate patch coverage is incomplete");
  let totalBytes = 0;
  for (const path of paths) {
    const entry = files[path];
    totalBytes += Buffer.byteLength(entry?.bytes ?? "");
    if (totalBytes > 16 * 1024 * 1024)
      throw Error("Candidate patch inputs exceed source byte bound");
    if (
      typeof entry?.bytes !== "string" ||
      Buffer.byteLength(entry.bytes) > 4 * 1024 * 1024 ||
      intakeHash(entry.bytes) !== entry.sha256
    )
      throw Error(
        "Candidate patch bytes do not match immutable source evidence",
      );
  }
  return Object.fromEntries(paths.map((p) => [p, files[p].bytes]));
}
