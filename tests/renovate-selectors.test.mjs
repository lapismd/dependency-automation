import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import semver from "semver";

const renovate = createRequire(
  realpathSync(
    fileURLToPath(
      new URL("../node_modules/renovate/package.json", import.meta.url),
    ),
  ),
);
const html = createRequire(renovate.resolve("node-html-parser"));
const select = createRequire(html.resolve("css-select"));
const selectors = select("css-what");

test("the actual Renovate HTML selector graph resolves the published security fixes", () => {
  const metadata = JSON.parse(
    readFileSync(select.resolve("css-what/package.json"), "utf8"),
  );
  assert(semver.gte(metadata.version, "8.1.0"));
});

test("selector serialization preserves escaped structural delimiters", () => {
  const input = ".scope\\{\\} body";
  assert.equal(selectors.stringify(selectors.parse(input)), input);
});

test("deep selector parsing does not exhaust the call stack", () => {
  const input = ":not(".repeat(10000) + "a" + ")".repeat(10000);
  assert.doesNotThrow(() => selectors.parse(input));
});

test("deep selector serialization does not exhaust the call stack", () => {
  let ast = [[{ type: "tag", name: "a", namespace: null }]];
  for (let i = 0; i < 10000; i += 1)
    ast = [[{ type: "pseudo", name: "not", data: ast }]];
  assert.equal(
    selectors.stringify(ast),
    ":not(".repeat(10000) + "a" + ")".repeat(10000),
  );
});

test("Renovate's HTML parser retains actual descendant, attribute and pseudo selectors", () => {
  const { parse } = renovate("node-html-parser");
  const document = parse(
    '<main><a class="asset" href="one.tgz">One &amp; two</a><a class="asset" hidden href="hidden.tgz">Hidden</a><a class="asset" href="readme.txt">Readme</a></main>',
  );
  const links = document.querySelectorAll(
    'main > a.asset[href$=".tgz"]:not([hidden])',
  );
  assert.deepEqual(
    links.map((link) => [link.getAttribute("href"), link.text]),
    [["one.tgz", "One & two"]],
  );
  assert.equal(document.querySelector("main:has(a.asset)")?.tagName, "MAIN");
});
