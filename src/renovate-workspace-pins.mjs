import { canonicalPreparationHold } from "./canonical-admission.mjs";
import { workspaceIntakeFacts } from "./canonical-workspace.mjs";
import { workspacePinMayAdvance } from "./canonical-workspace-overrides.mjs";

export function workspaceOverrideRules(repo, node, graph) {
  const policy = repo.canonicalIntake?.policy;
  if (
    policy?.schemaVersion !== 2 ||
    canonicalPreparationHold(
      repo,
      { ...node, updates: node.admittedUpdates },
      graph,
    )
  )
    return [];
  const manifests = new Map(
    repo.manifests.map((entry) => [entry.path, entry.manifest]),
  );
  const facts = workspaceIntakeFacts(policy, {
    "pnpm-workspace.yaml": JSON.stringify(repo.workspace),
    "pnpm-lock.yaml": JSON.stringify(repo.lock),
    ...Object.fromEntries(
      policy.manifests.map((path) => [
        path,
        JSON.stringify(manifests.get(path)),
      ]),
    ),
  });
  return Object.entries(repo.workspace.overrides ?? {}).flatMap(
    ([name, pin]) => {
      if (
        !policy.dependencies.includes(name) ||
        !workspacePinMayAdvance(facts, name, pin, node.admittedUpdates)
      )
        return [];
      const target = node.admittedUpdates.find(
        (update) => update.name === name,
      ).target;
      return [
        {
          matchPackageNames: [name],
          matchDepNames: [name],
          matchFileNames: ["pnpm-workspace.yaml"],
          matchDepTypes: ["pnpm-workspace.overrides"],
          enabled: true,
          rangeStrategy: "bump",
          allowedVersions: `/^${target.replaceAll(".", "\\.")}$/`,
        },
      ];
    },
  );
}
