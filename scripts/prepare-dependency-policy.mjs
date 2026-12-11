import { resolve } from "node:path";
import { installDependencySpecPolicy } from "../src/dependency-spec-policy.mjs";
const [root] = process.argv.slice(2);
if (!root) throw Error("Usage: prepare-dependency-policy.mjs <checkout>");
await installDependencySpecPolicy(resolve(root));
