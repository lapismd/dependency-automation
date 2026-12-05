import { readFile } from "node:fs/promises";
import { validateCurrentAdmission } from "../src/admission-policy-transport.mjs";
const graph = JSON.parse(await readFile(process.env.LAPIS_INVENTORY, "utf8"));
await validateCurrentAdmission(graph, process.env.LAPIS_TARGET_REPOSITORY);
console.log("Database operator admission is current at the writer boundary.");
