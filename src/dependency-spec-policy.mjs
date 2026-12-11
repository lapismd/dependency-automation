import semver from "semver";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** Install only the content-based version policy; all functional lanes remain. */
export function dependencySpecPolicy(config, manifest) {
  if ([...config.matchAll(/\bspecFirst\s*:\s*\{/g)].length !== 1)
    throw Error("Dependency policy needs one explicit specFirst object");
  const declared = [
    ...config.matchAll(/\bdependencyUpdates\s*:\s*(true|false)/g),
  ];
  if (declared.length > 1)
    throw Error("Dependency policy needs one explicit specFirst object");
  if (declared.length)
    config = config.replace(
      /\bdependencyUpdates\s*:\s*(true|false)/,
      "dependencyUpdates: true",
    );
  else
    config = config.replace(
      /\bspecFirst\s*:\s*\{/,
      "specFirst: {\n      dependencyUpdates: true,",
    );
  const next = structuredClone(manifest);
  for (const type of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
  ])
    if (Object.hasOwn(next[type] ?? {}, "@lapismd/spec-validator")) {
      const current = next[type]["@lapismd/spec-validator"];
      const minimum = semver.minVersion(current);
      if (!minimum || semver.lt(minimum, "0.2.2"))
        next[type]["@lapismd/spec-validator"] = "^0.2.2";
    }
  return { config, manifest: next };
}

export async function installDependencySpecPolicy(
  root,
  { optional = false } = {},
) {
  let config;
  try {
    config = await readFile(join(root, "spec-validator.config.mjs"), "utf8");
  } catch (error) {
    if (optional && error.code === "ENOENT") return false;
    throw error;
  }
  const manifest = JSON.parse(
    await readFile(join(root, "package.json"), "utf8"),
  );
  // Repositories without a spec-first gate already accept version-only edits.
  if (optional && !/\bspecFirst\s*:/.test(config)) return false;
  const next = dependencySpecPolicy(config, manifest);
  await writeFile(join(root, "spec-validator.config.mjs"), next.config);
  await writeFile(
    join(root, "package.json"),
    JSON.stringify(next.manifest, null, 2) + "\n",
  );
  return true;
}
