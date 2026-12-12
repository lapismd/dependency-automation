import { readFile } from "node:fs/promises";
import { resolveCandidate } from "../src/candidate-resolution.mjs";

const graph = JSON.parse(await readFile(process.env.LAPIS_INVENTORY, "utf8"));
const repository = process.env.LAPIS_TARGET_REPOSITORY;
const repo = graph.repositories.find((r) => r.repository === repository);
const node = graph.waveAdmission?.nodes.find(
  (n) => n.repository === repository,
);
if (!repo) throw Error("Candidate preflight: repository is outside inventory");
if (repo.canonicalIntake?.policy?.schemaVersion === 2) {
  if (
    node?.sourceSha !== repo.sourceSha ||
    node.status !== "admitted" ||
    !node.admittedUpdates?.length
  )
    throw Error(
      "Candidate preflight requires exact admitted source and targets",
    );
  console.log(
    JSON.stringify(
      await resolveCandidate(
        repo,
        node.admittedUpdates.map((u) => ({
          ...u,
          integrity: graph.registry?.[u.name]?.[u.target]?.integrity,
        })),
      ),
    ),
  );
} else {
  console.log(
    "Workspace graph preflight does not apply; source profile and post-upgrade guards remain required.",
  );
}
