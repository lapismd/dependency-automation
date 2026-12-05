import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { mkdir, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import YAML from "yaml";

const renovateRoot = realpathSync(
  fileURLToPath(new URL("../node_modules/renovate/", import.meta.url)),
);
const renovate = createRequire(path.join(renovateRoot, "package.json"));
const bunyan = createRequire(renovate.resolve("bunyan"));

test("unused optional rotation is absent from both installation and audited lock", () => {
  const lock = YAML.parse(
    readFileSync(new URL("../pnpm-lock.yaml", import.meta.url), "utf8"),
  );
  assert.deepEqual(lock.ignoredOptionalDependencies, ["mv"]);
  assert(
    !Object.keys(lock.packages).some((key) =>
      /^(?:mv|rimraf@2|glob@6)@?/.test(key),
    ),
  );
  assert.throws(() => bunyan.resolve("mv"), { code: "MODULE_NOT_FOUND" });
});

test("actual Renovate JSON stdout, file and problem logs work without rotation", async (t) => {
  // Renovate normalizes LOG_FILE to lowercase, including its directory.
  const root = path.join(tmpdir(), `lapis-renovate-logs-${randomUUID()}`);
  await mkdir(root);
  t.after(() => rm(root, { recursive: true, force: true }));
  const log = path.join(root, "worker.jsonl");
  const entry = new URL(
    "logger/index.js",
    new URL("file://" + renovateRoot + "/dist/"),
  );
  const script = `const { init, logger, getProblems } = await import(${JSON.stringify(entry.href)});
    await init();
    logger.info({ repository: "example/consumer" }, "rotation-free-info");
    logger.warn({ repository: "example/consumer" }, "rotation-free-warning");
    if (getProblems().filter(row => row.level === 40 && row.msg === "rotation-free-warning").length !== 1) throw Error("Problem log lost");`;
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", script],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        LOG_FORMAT: "json",
        LOG_LEVEL: "info",
        LOG_FILE: log,
        RENOVATE_LOG_FILE: log,
        LOG_FILE_FORMAT: "json",
      },
      timeout: 30000,
    },
  );
  assert.equal(result.status, 0, result.stderr);
  for (const output of [result.stdout, await readFile(log, "utf8")]) {
    const rows = output
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    assert.deepEqual(
      rows.map((row) => row.msg),
      ["rotation-free-info", "rotation-free-warning"],
    );
    assert(rows.every((row) => row.repository === "example/consumer"));
  }
});

test("Renovate retains its explicit rejection of rotating-file logs", async () => {
  const { withSanitizer } = await import(
    new URL(
      "logger/with-sanitizer.js",
      new URL("file://" + renovateRoot + "/dist/"),
    )
  );
  assert.throws(
    () => withSanitizer({ type: "rotating-file" }),
    /Rotating files aren't supported/,
  );
});
