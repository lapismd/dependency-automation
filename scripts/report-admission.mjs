import { readFile } from "node:fs/promises";
import { reportAdmission } from "../src/admission-policy-transport.mjs";
const graph = JSON.parse(await readFile("reports/inventory.json", "utf8"));
await reportAdmission(graph);
console.log(
  "Database policy application and public source readiness recorded.",
);
