# Reconciliation and review policy

Before minting a writer App token, schema2 workspace candidates MUST resolve the immutable inventory's exact selected manifest targets with the source-pinned pnpm in a disposable data-only workspace. The resolver MUST disable lifecycle scripts and pnpm hooks, omit credentials and source configuration files, clean up on every outcome, and apply the same complete lock-closure verifier as post-upgrade preparation. A failed preflight MUST prevent writer execution; it MUST NOT fabricate a green candidate check. Other source profiles retain their existing preparation gates.

The native updater pairs a source-qualified schema-2 exact workspace override
with its admitted patch target. Rules bind the exact package, workspace path and
native override dependency type; conflicting, unselected or unsupported pins
remain disabled. Source facts and the complete preparation policy are rechecked.

When database admission is configured, inventory and writer jobs obtain their own
short-lived OIDC identity. Writers revalidate the exact policy before App minting
and before execution; a running native Renovate process is stopped when its
bounded policy lease detects revocation. Auto-merge disablement is a final native
rule and cannot be overridden by a previously qualified rolling PR.

Generated configuration uses the pinned Renovate 44 nested dependency-dashboard
object with `enabled: false`; audit repair MUST NOT turn on a second dashboard
or relax path, catalog, version and ownership restrictions. The native validator
and package-rule engine qualify the actual installed version's configuration.

DA-REL-006 may select only an explicitly operator-enabled source SDK regex
profile. Its existing trusted post-upgrade command owns native seeded artifacts;
ordinary npm management, default artifact checks, admission holds and write gates
remain unchanged. No live Desktop capability entry is supplied here.

The runner uses generated central rules, not consumer-controlled Renovate
configuration. `scripts/configure-renovate.mjs` selects a target only from the
validated inventory. `renovate.config.cjs` binds that generated configuration,
the single allowed post-upgrade command and explicit write activation.

Canonical opt-ins retain the exact governed `pnpm-workspace.yaml` path alongside
their exact chapter paths in native post-upgrade artifact filters. This allows
the validated filesystem repair to replace native package-file bytes in the
final commit. Ordinary sources retain only the deterministic Changeset filter;
no manifest, source-code or broad specification wildcard is added. The workspace
remains subject to the complete source-owned semantic/scope validation.

Manual recovery binds the exact stored operation, completed originating run,
current state revision and empty dependency branch/PR evidence. If source has
advanced, a separate exact current-source input and immutable-tree projection
must prove either unchanged non-operational code/inputs or an unchanged exact
operation target surface. The latter binds the operation ID and exact root
manifest, lockfile, workspace, canonical-intake policy and targeted manifest
blobs while allowing unrelated source surfaces to advance only after the current
source is independently qualified. A separately qualified lock-only prerequisite
may use the same operation binding when every non-lock target-surface blob is
identical and both exact Git lock blobs have the same admitted-package
projection. That projection covers direct and transitive target references,
package/snapshot identities and integrities, catalogs, patches and lock metadata;
any target drift rejects. This
only records recovery; fresh ordinary planning, current-source qualification,
source revalidation and every writer/merge gate still apply. No repair branch or
live state is overwritten to resume an old attempt.

Manual partial-operation reconciliation is distinct from recovery. It binds the
exact admitted operation, completed originating run and current state revision,
requires qualified advanced public source with empty dependency branch/PR/orphan
evidence, and records only a strict target partition already proven by ordinary
manifest, retained-minimum, peer and lock facts. Fresh planning must independently
admit the remaining targets before the App writer runs; the reconciliation input
cannot select or widen their generated update.

## DA-REC-001 — Restricted update managers

**Requirement.** Generated reconciliation MUST handle only eligible first-party npm dependencies within discovered active manifest paths.

### Acceptance details

- All packages MUST start disabled; only the first-party npm scopes MAY be enabled.
- Own packages, excluded packages and unpublished or prerequisite-ineligible versions MUST be ignored or disabled.
- Existing exact/caret/tilde styles and peer support MUST be retained, with widening only when the candidate falls outside support.
- Consumer-local Renovate settings MUST NOT override central target restrictions.

## DA-REC-002 — Compatible and breaking reviews

**Requirement.** Compatible updates MAY auto-merge only after checks succeed and repository rules permit; major and pre-1.0 minor updates MUST remain separate compatibility drafts.

### Acceptance details

- Compatible changes MUST use one grouped rolling PR per consumer.
- Breaking families MUST disable auto-merge and remain draft PRs.
- Native platform auto-merge and ignored tests MUST remain disabled; stale branches MUST be refreshed.
- Existing review/merge requirements MUST NOT be bypassed or replaced with manufactured approvals.

## DA-REC-003 — Explicit write activation

**Requirement.** Reconciliation MUST default to pilot dry-run and require explicit operator activation before repository writes or broader rollout.

### Acceptance details

- Only `LAPIS_DEPENDENCY_WRITES=true` MAY enable writes; unset values MUST select full dry-run.
- Full phase MUST require `LAPIS_DEPENDENCY_PHASE=full`; other values MUST retain pilot selection.
- Scheduled scans MUST require `LAPIS_DEPENDENCY_SCHEDULE=true`; manual diagnosis MUST remain available.
- Writable planning and App minting MUST pass the actual coordinator advisory preflight, with App key and bot author additionally required before writable reconciliation.

## DA-REC-004 — Constrained execution

**Requirement.** The runner MUST constrain post-upgrade execution and credentials to the reviewed coordinator contract.

### Acceptance details

- Tokens MUST be minted for one selected repository with contents/PR writes and checks/status reads.
- The only allowed post-upgrade command MUST be the exact coordinator `prepare-pr.mjs` entrypoint with source-bound workspace context and output paths.
- General package scripts and unrestricted environment exposure MUST remain disabled.
- Reconciliation MUST NOT prune stale branches automatically; wave mode adds explicit repair ownership.

## Native artifact reporting

Native artifact-error status writes MUST be disabled for the status-read-only
token. Preparation errors MUST retain native PR reporting and functional CI/merge
gates rather than require additional status-write authority. A Renovate terminal
`*-error` repository result MUST fail the coordinator job even when the Renovate
process exits zero. A nonempty native `artifactErrors` event MUST also fail the
job even when Renovate later reports the repository result as `done`, so an
incomplete candidate and its native warning cannot appear as successful
reconciliation.

## DA-REC-005 — Native review context

**Requirement.** Generated dependency PR notes MUST add bounded, escaped, public-source review context through Renovate's native `prBodyNotes`, preserving its package table, release notes, configuration, controls and metadata.

### Acceptance details

- Context MUST identify the exact consumer source and available wave observation/policy revision, discovered paths, compatibility and release-intent policy without claiming that earlier CI qualifies a later PR head.
- Candidates and holds MUST be labelled as repository scan evidence, not the current PR diff; incomplete or absent wave/CI evidence MUST remain explicit.
- The native rebase/retry checkbox MUST retain its native marker and meaning, with the next eligible coordinator run respecting source/manual-repair holds, current-head CI and repository protections; no unwired action checkbox MAY be added.
- Updating an existing body MUST replace only one well-formed Lapis-managed section or the exact legacy Lapis note, leaving native bytes and maintainer additions intact; ambiguous sections MUST stop the update.

## Wave scheduling boundary

The default flat matrix remains the rollback path. Explicit wave mode selects
only admitted consumers and restricts generated versions to their admitted
candidate set. Durable admission precedes writable consumer execution; current
source/repair ownership is read again before invoking Renovate. See [waves](waves.md).

Wave-mode auto-merge additionally requires complete current PR-head workflow
coverage, an exact already-qualified candidate and current source ancestry.
Revalidation refreshes the inventory before generating executable rules. A new
or regenerated head waits for its own CI rather than inheriting an earlier green
head. Closed breaking-family branches hold that family; compatible work in a
different family remains eligible. Workspace catalogs move only with all their
references jointly admitted, including preservation of peer support.

Compound runtime support follows [DA-WAVE-006](waves.md#da-wave-006--compound-support-ranges): per-path native lockfile rules preserve existing support while exact candidate lock and CI evidence continue to gate auto-merge.

Wave inventory prepares the exact reviewed standard provenance-verifier CLI
through the owned pinned setup action. Verification remains a read-only
publication-evidence gate and never broadens the latest-only candidate policy.

Public publication collection reuses inventory's existing contents-read workflow
token. It has no App credentials or new permissions and cannot replace separate
state/write admission. Unavailable artifact access leaves evidence unknown.

Opted-in canonical preparation extends post-upgrade file filters with only its
reviewed exact chapter paths. The runner still executes only the shared
preparation command, with lifecycle scripts disabled and manual branches held.
When its single-development profile independently qualifies, the exact matching
`pnpm-workspace.overrides` edge MUST be admitted alongside the root development
dependency at the same target. This does not enable peer/runtime edges, another
workspace file, compound selectors, catalogs or other overrides.

DA-PUB-003 channel targets use exact admitted path/type/version rules with
`respectLatest: false` only on those individually approved rules. Default and
flat configuration retain latest protection, breaking drafts and all CI gates.

DA-WAVE-009 carries an explicit exact scope binding through generated context
and rejects missing or revoked authority before artifact copyback. Dependency
PR context labels SDK-only selection and preserves bounded deferred Core/private
constraints; it must not describe selected admission as full-source acceptance.
An unrelated PR is not evidence of an uncertain target write. Exact owned
branch/candidate manifest-lock coverage remains required before normal replay.

PR context MUST distinguish base/source CI from candidate preparation and final-head qualification; an admitted plan does not claim a passing candidate.
