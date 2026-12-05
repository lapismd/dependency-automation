const summary = (value, limit = 180) => {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
};

const base = (node) => ({
  repository: node.repository,
  sourceSha: node.sourceSha,
});

function sourceFact(node, fact) {
  if (fact.kind === "source-preparation")
    return {
      code: "source-preparation",
      category: "source-preparation",
      summary: fact.summary,
      detail: fact.detail,
      remediation: fact.remediation,
      ...base(node),
      package: fact.name,
      path: fact.path,
    };
  const name = fact.name ?? "Registry prerequisite";
  const unpublished = fact.kind === "unpublished-registry";
  return {
    code: fact.kind,
    category: "publication",
    summary: unpublished
      ? `${name} is not published`
      : `${name} is unavailable for this consumer`,
    detail: fact.message,
    remediation: `Qualify or publish ${name}, then refresh coordinator evidence.`,
    ...base(node),
    ...(fact.name ? { package: fact.name } : {}),
    ...(fact.path ? { path: fact.path } : {}),
  };
}

function hold(node, detail) {
  if (/operator (?:admission )?policy|database admission policy/i.test(detail))
    return {
      code: "operator-admission",
      category: "policy-exclusion",
      summary: "Automation is restricted by operator settings",
      detail,
      remediation:
        "Open Automation settings or this repository's Settings tab to review its enabled state and package scope. Apply the intended policy through the coordinator; source preparation and qualification remain separate requirements.",
      ...base(node),
    };
  if (/^Changesets onboarding required$/i.test(detail))
    return {
      code: "changesets-onboarding",
      category: "source-preparation",
      summary: "Changesets onboarding is missing",
      detail:
        "Dependency automation cannot prepare release intent until this repository has its source-owned Changesets configuration and checks.",
      remediation:
        "Add and review Changesets onboarding in this repository, including .changeset/config.json and dependency PR preparation/CI, then refresh coordinator evidence. Rerunning the coordinator cannot install this configuration.",
      ...base(node),
    };
  if (detail === "incomplete public source coverage")
    return {
      code: "coordinator-coverage",
      category: "qualification",
      summary: "Dependency source collection is incomplete",
      detail:
        "Coordinator collection is blocking dependency planning; this is not a source-code task in this repository.",
      remediation:
        "See Coordinator collection for the affected scope and retry status. If collection keeps failing, repair coordinator access or source configuration.",
    };

  if (/outside pilot phase/i.test(detail))
    return {
      code: "rollout-phase",
      category: "rollout",
      summary: "Requires full rollout",
      detail,
      remediation:
        "Review pilot evidence and explicitly promote the rollout phase.",
      ...base(node),
    };
  if (
    /source-owned canonical preparation|preparation does not support/i.test(
      detail,
    )
  )
    return {
      code: "source-preparation",
      category: "source-preparation",
      summary: "Source preparation does not support this update",
      detail,
      remediation:
        "Extend the repository's canonical preparation contract or split this update into a supported set.",
      ...base(node),
    };
  if (
    /excluded .*deno|writes are not authorized|graph observation only/i.test(
      detail,
    )
  )
    return {
      code: "policy-exclusion",
      category: "policy-exclusion",
      summary: "Dependency writes are excluded by policy",
      detail,
      remediation:
        "Review the repository exclusion policy before enabling dependency writes.",
      ...base(node),
    };
  if (
    /previous admission .* has no observed PR|reconcile operation before retry/i.test(
      detail,
    )
  )
    return {
      code: "operation-reconciliation",
      category: "branch-reconciliation",
      summary: "Dependency operation requires reconciliation",
      detail,
      remediation:
        "Open the recovery assessment and originating run below. Use a guarded retry only when branch/PR state is empty; review retained branches first. A normal rerun cannot clear an uncertain attempt.",
      ...base(node),
    };
  if (/retained branch|repair-owned branch|reconcil/i.test(detail))
    return {
      code: "branch-reconciliation",
      category: "branch-reconciliation",
      summary: "Dependency branch requires reconciliation",
      detail,
      remediation:
        "Review the retained branch, then merge it through a pull request or retire it.",
      ...base(node),
    };
  if (
    /unavailable registry|unpublished registry|publication|registry prerequisite/i.test(
      detail,
    )
  )
    return {
      code: "publication-hold",
      category: "publication",
      summary: "Publication prerequisite is not ready",
      detail,
      remediation:
        "Qualify the named publication prerequisite, then refresh coordinator evidence.",
      ...base(node),
    };
  if (/private profile|remains pinned|archive projection/i.test(detail))
    return {
      code: "product-constraint",
      category: "product-constraint",
      summary: "Product qualification remains required",
      detail,
      remediation:
        "Complete the named product qualification before removing its explicit hold.",
      ...base(node),
    };
  return {
    code: "explicit-hold",
    category: "other",
    summary: summary(detail),
    detail,
    remediation:
      "Review this hold in the source repository, then refresh coordinator evidence.",
    ...base(node),
  };
}

function waitAttention(wait) {
  const coordinates = {
    repository: wait.repository,
    package: wait.package,
    ...(wait.path ? { path: wait.path } : {}),
  };
  if (/channel-not-admitted:/i.test(wait.reason))
    return {
      code: "channel-admission",
      category: "publication",
      summary: "Published package requires channel review",
      detail: wait.reason,
      remediation: `Review the exact channel policy for ${wait.package}, then refresh coordinator evidence.`,
      ...coordinates,
    };
  if (/publisher-contract-unreviewed/i.test(wait.reason))
    return {
      code: "publisher-policy",
      category: "publication",
      summary: "Publisher contract requires review",
      detail: wait.reason,
      remediation: `Review and qualify the publisher policy for ${wait.package}, then refresh coordinator evidence.`,
      ...coordinates,
    };
  if (
    /provenance-unknown: publication-(?:manifest-mismatch|artifact-unknown)/i.test(
      wait.reason,
    )
  )
    return {
      code: "publication-verification",
      category: "publication",
      summary: `Publication evidence for ${wait.package} needs repair`,
      detail: wait.reason,
      remediation: `Inspect the originating release workflow and retained manifest/artifact evidence in ${wait.repository}. Repair or reverify the exact published bytes; do not republish an existing version to clear this hold.`,
      ...coordinates,
    };
  return {
    code: "upstream-publication",
    category: "publication",
    summary: `Waiting for ${wait.package}`,
    detail: wait.reason,
    remediation: `Complete qualification or publication in ${wait.repository}, then refresh coordinator evidence.`,
    ...coordinates,
  };
}

/** Public presentation projection only. It never grants command authority. */
export function nodeAttention(
  node,
  preparation = [],
  collectionIncomplete = false,
) {
  const result = [];
  const sourceFacts = [...(node.sourceHoldFacts ?? []), ...preparation];
  const facts = new Set(sourceFacts.map((fact) => fact.message));
  for (const detail of node.holds ?? [])
    if (!facts.has(detail)) result.push(hold(node, detail));
  for (const fact of sourceFacts) result.push(sourceFact(node, fact));
  for (const branch of node.branchHolds ?? [])
    result.push({
      code: "branch-reconciliation",
      category: "branch-reconciliation",
      summary: "Dependency branch requires reconciliation",
      detail: branch.reason,
      remediation:
        "Review the retained branch, then merge it through a pull request or retire it.",
      repository: node.repository,
      sourceSha: branch.head,
      branch: branch.branch,
    });
  const waits = new Set();
  for (const wait of node.waits ?? []) {
    const id = `${wait.repository}\0${wait.package}\0${wait.reason}`;
    if (waits.has(id)) continue;
    waits.add(id);
    result.push(waitAttention(wait));
  }
  if (node.ownership?.state === "repair-owned")
    result.push({
      code: "repair-ownership",
      category: "branch-reconciliation",
      summary: "Manual repair ownership",
      detail: node.ownership.reason,
      remediation:
        "Review the manually owned branch and reconcile it without overwriting maintainer work.",
      ...base(node),
    });
  if (!collectionIncomplete && node.acceptance?.state !== "qualified")
    result.push({
      code: "source-qualification",
      category: "qualification",
      summary: summary(node.acceptance.reason),
      detail: node.acceptance.reason,
      remediation:
        "Open current checks, resolve the failing or incomplete run, then refresh coordinator evidence.",
      ...base(node),
    });
  return result.slice(0, 128);
}
