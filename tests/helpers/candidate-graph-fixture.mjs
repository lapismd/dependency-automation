import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import YAML from "yaml";
import { intakeHash } from "../../src/canonical-intake.mjs";
import { workspaceIntakeFacts } from "../../src/canonical-workspace.mjs";
const explorer = "@lapis-notes/file-explorer";
const api = "@lapis-notes/api";
export function fixture(repository) {
  const f = JSON.parse(
    gunzipSync(
      readFileSync(
        new URL(
          `../fixtures/${repository}-file-explorer-intake.json.gz`,
          import.meta.url,
        ),
      ),
    ),
  );
  const policyBytes = JSON.stringify(f.policy);
  const parse = (side) => ({
    repository: f.repository,
    sourceSha: f.sourceSha,
    workspace: YAML.parse(f[side]["pnpm-workspace.yaml"]),
    lock: YAML.parse(f[side]["pnpm-lock.yaml"]),
    manifests: f.policy.manifests.map((path) => ({
      path,
      manifest: JSON.parse(f[side][path]),
    })),
    candidateFiles: Object.fromEntries(
      Object.entries(f.patches).map(([p, bytes]) => [
        p,
        { bytes, sha256: intakeHash(bytes) },
      ]),
    ),
    canonicalIntake: {
      policy: f.policy,
      policyBytes,
      sha256: intakeHash(policyBytes),
    },
  });
  const before = workspaceIntakeFacts(f.policy, f.before);
  const after = workspaceIntakeFacts(f.policy, f.after);
  const updates = [];
  for (const [path, groups] of Object.entries(before.manifests))
    for (const [type, entries] of Object.entries(groups))
      for (const [name, old] of Object.entries(entries)) {
        const next = after.manifests[path][type][name];
        if (!old.version || old.version === next.version) continue;
        updates.push({
          repository: f.repository,
          path,
          type,
          name,
          current: old.version,
          target: next.version,
          targetRange: next.range,
          compatibility: "compatible",
          integrity: next.integrity,
        });
      }
  const graph = { available: {}, registry: {} };
  for (const u of updates) {
    graph.available[u.name] = [u.current, u.target];
    graph.registry[u.name] = { [u.target]: { integrity: u.integrity } };
  }
  graph.registry[explorer]["0.2.14"].dependencies = { [api]: "^0.12.0" };
  const node = { repository: f.repository, sourceSha: f.sourceSha, updates };
  return { repo: parse("before"), graph, node, raw: f };
}
