import test from "node:test";
import assert from "node:assert/strict";
import { inventory } from "../src/github.mjs";
import { sourceCoverage } from "../src/wave-coverage.mjs";
const repository = "lapismd/source",
  sha = "a".repeat(40);
const ok = (data) => ({ ok: true, status: 200, json: async () => data });
const blob = (value) => ok({ content: Buffer.from(value).toString("base64") });
function fetcher(failure = "workflow") {
  return async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/source"))
      return ok({
        private: false,
        visibility: "public",
        default_branch: "main",
      });
    if (path.includes("/branches/")) return ok({ commit: { sha } });
    if (path.includes("/git/trees/"))
      return ok({
        truncated: failure === "tree",
        tree: [
          { type: "blob", path: "package.json", sha: "manifest" },
          {
            type: "blob",
            path: ".github/workflows/check.yml",
            sha: "workflow",
          },
        ],
      });
    if (path.endsWith("/manifest"))
      return blob(
        failure === "manifest"
          ? "invalid-json"
          : '{"name":"application","private":true}',
      );
    throw Error("provider response with confidential diagnostics");
  };
}
test("later public metadata failure retains complete source ownership without leaking its error", async () => {
  const graph = await inventory([{ repository, phase: "pilot" }], {
    publicOnly: true,
    waveEvidence: true,
    fetcher: fetcher(),
  });
  assert.equal(graph.repositories.length, 1);
  assert.equal(graph.repositories[0].collectionFailure, "source-metadata");
  assert.equal(graph.repositories[0].lock, null);
  assert.equal(graph.coverage[0].scope, "dependency-chain");
  assert.equal(graph.coverage[0].sourceSha, sha);
  assert(!JSON.stringify(graph).includes("confidential"));
});
test("missing trees or manifests cannot claim bounded ownership", async () => {
  for (const failure of ["tree", "manifest"]) {
    const graph = await inventory([{ repository, phase: "pilot" }], {
      publicOnly: true,
      waveEvidence: true,
      fetcher: fetcher(failure),
    });
    assert.equal(graph.repositories.length, 0);
    assert.equal(graph.coverage.length, 1);
    assert(!JSON.stringify(graph).includes(repository));
    assert.equal(sourceCoverage(graph).gaps[0].scope, "global");
  }
});
test("registry optional and peer prerequisites extend affected scope transitively", () => {
  const source = {
    repository,
    sourceSha: sha,
    visibility: "public",
    collectionFailure: "source-metadata",
    manifests: [{ manifest: { name: "@lapismd/source" } }],
  };
  const graph = {
    repositories: [
      source,
      {
        repository: "lapismd/consumer",
        manifests: [
          { manifest: { dependencies: { "@lapismd/indirect": "^1.0.0" } } },
        ],
      },
      { repository: "lapismd/independent", manifests: [] },
    ],
    packages: [{ repository, name: "@lapismd/source" }],
    registry: {
      "@lapismd/indirect": {
        "1.0.0": { optionalDependencies: { "@lapismd/peer": "*" } },
      },
      "@lapismd/peer": {
        "1.0.0": { peerDependencies: { "@lapismd/source": "*" } },
      },
    },
    coverage: [
      {
        opaqueId: "b".repeat(64),
        scope: "dependency-chain",
        repository,
        sourceSha: sha,
      },
    ],
  };
  assert.deepEqual(sourceCoverage(graph).gaps[0].affectedRepositories, [
    "lapismd/consumer",
    repository,
  ]);
});
