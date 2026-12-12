The Renovate HTML selector chain MUST use the released css-what 8.1.0 security
fix through the exact css-select 5.2.2 dependency boundary. This reviewed
cross-major resolution retains actual HTML selector behavior and prevents raw
structural delimiter serialization and deeply nested parser/serializer stack
exhaustion. All advisory and write-admission gates remain enforced.

# Specification governance

The coordinator pins the released minimatch11.0.10 patch throughout its tool graph; ordinary verification and read-only advisory inventory remain required. The unsupported optional Bunyan file-rotation feature is omitted with pnpm ignoredOptionalDependencies for mv; its glob6 chain is absent from the frozen lock and installation. Runtime regressions retain JSON stdout, file and problem logging and Renovate's explicit rotation rejection. No audit finding is suppressed.

Database admission parsing, OIDC transport and writer guards have dedicated
spec-first mapping and offline regressions. Tests do not mint live App tokens or
modify operator policy; source-owned preparation remains independently governed.
The workspace override helper shares the canonical intake mapping and retains
independent regressions for exact selected pins and unsupported override scope.

Read-only recovery assessment belongs to the durable-wave specification map;
its report projection cannot grant writer authority.

The wave coverage module maps to the Waves requirement alongside planner and attention projection. Its dependency-chain proof never replaces discovery, current-source qualification or private-data boundaries.

The coordinator resolves Cross Spawn 7 to registry patch 7.1.1 for GHSA-w3gc-668g-rf8f. This dependency refresh removes the known fixed advisory without approving a finding or changing any write gate.

Coordinator audit repair updates the pinned Renovate 44 line and Minimatch 11
and constrains vulnerable Cross Spawn 7 and Tar 7 resolutions to reviewed patched
registry versions. Tar 8 is an explicit compatibility change qualified by the
native Renovate/artifact and publication-verifier suites. No advisory approval,
suppression, audit bypass or repository write permission is inherited or added.

Seeded SDK artifact data, policy, native generation and filesystem adapters map
to DA-REL-006 under Release intent and Consumer integration; normal ownership,
explicit capability decisions and independent source gates remain required.

The source-owned tagged-workspace publication verifier maps to DA-PUB-005 and
Waves; this registration changes no publisher execution or completion authority.

S6 operational drift and advisory admission are mapped to DA-OPS-001 through
DA-OPS-003. Normal source checks validate both policy schemas, retained runtime
exclusions and upstream version-template pins; live audit success is a separate
write preflight, never inferred from syntax/spec qualification.

The authority order is workspace/repository guidance, canonical requirements,
source/public contracts and tests, then operational README and rollout records.
QMD search is discovery; the returned canonical file remains authoritative.

The repository description, About website and README specification badge link
to the [published book](https://lapismd.github.io/dependency-automation/)
governed by DA-DOC-002. Canonical source remains under `spec/src`.

## DA-GOV-001 — Canonical functionality

**Requirement.** Protected coordinator behavior MUST have concise canonical requirements and mapped source ownership before or with implementation changes.

### Acceptance details

- `SUMMARY.md` MUST index every canonical chapter.
- Requirements MUST have unique `DA-<AREA>-NNN` identifiers, one normative statement and two to four acceptance bullets.
- Planned rollout work MUST remain distinct from implemented and verified behavior.
- Supporting records and generated books MUST NOT replace canonical authority.

## DA-GOV-002 — Verification evidence

**Requirement.** Every requirement MUST have exactly one verification row with an allowed status and concrete evidence.

### Acceptance details

- Missing, duplicate or orphan requirement rows MUST fail validation.
- Status MUST be `Implemented`, `In progress` or `Planned`.
- Local, hosted and consumer qualification MUST be reported separately.

## DA-GOV-003 — Spec-first and discovery

**Requirement.** Protected changes MUST update every mapped canonical owner, and unresolved change discovery or unmapped protected paths MUST fail closed.

### Acceptance details

- Local checks MUST use Jujutsu when available and Git otherwise, with parallel work isolated in `jj workspace add` rather than `git worktree add`; CI MUST inspect its complete source range.
- Tests and generated artifacts MUST NOT stand in for owning chapter changes.
- Maintainers MUST run `pnpm spec:search` before broad canonical scans; conceptual queries MAY use `--semantic`.
- `spec-validator doctor` and QMD checks MUST verify host wiring without entering CI's network-independent canonical checks.

## DA-GOV-004 — Generated and private state

**Requirement.** Generated book output, QMD databases, operational reports, caches and credentials MUST remain outside tracked canonical source and public site input.

### Acceptance details

- Ignore rules MUST cover `spec/book/`, `.qmd/index.sqlite*`, `reports/`, `.renovate/` and local state.
- Only committed specification source MAY determine the public book.
- Secrets, tokens, private API bodies and live report snapshots MUST NOT be copied into the book or its artifact.

## DA-GOV-005 — Patched worker dependency resolutions

**Requirement.** The coordinator MUST use patched glob and minimatch resolutions while preserving the reviewed Renovate worker's file-selection and cleanup contracts.

### Acceptance details

- Installed direct and transitive resolutions MUST use glob at least 14.0.2 and minimatch at least 11.0.1 for GHSA-3g3m-2fjr-6pw4 and GHSA-g3hv-75wg-m249 respectively.
- Compatibility tests MUST exercise the actual Renovate matcher and the resolved glob/rimraf selection and bounded-cleanup behavior.
- Unsupported optional rotation MAY be omitted only while its dependency chain is absent from the audited graph and real stdout, file and problem logging pass; other audit findings MUST remain visible without inherited waivers.

## Source change map

`spec-validator.config.mjs` is executable authority for path classification.
The reviewed dependency-update policy compares complete version changes and
lockfile refreshes independently of author or PR/main event. All other protected
source retains its mapped canonical owners.

| Protected area                                             | Canonical owner                                                                              |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Discovery, registry closure, inventory                     | Inventory                                                                                    |
| Repository/monitoring scope                                | Repository policy                                                                            |
| Renovate configuration and guarded runner                  | Reconciliation / workflow wiring                                                             |
| Post-upgrade release intent                                | Release intent                                                                               |
| Consumer workflows, wrappers and templates                 | Consumer integration                                                                         |
| Audit and authentication detector                          | Monitoring                                                                                   |
| Profile validator and writer                               | Organization profile refresh                                                                 |
| Notification entrypoint                                    | Release notifications                                                                        |
| Hosted workflows                                           | Owning function plus workflow wiring; check/Pages additionally govern specification delivery |
| Spec config, book/QMD wiring, guidance, repository checker | Governance                                                                                   |
| Package manifest / lockfile                                | Governance and specification delivery                                                        |

The repository enables content-based dependency exemptions through the released
Deno-free `@lapismd/spec-validator` range; current versions live in its manifest
and lockfile.
`pnpm verify` retains formatter, syntax/workflow-pin checks and the complete
functional test suite, then runs canonical validation, book build and spec-first.
Rollout status-only edits in `PLAN.md` do not require unrelated canonical edits.

Wave planning/evidence/state/attention and their CLI entrypoints map to `waves.md`.
The coordinator state branch is operational storage, never canonical book input.

The bounded public-file and sanitized HTTP-response modules share discovery's
Inventory and Repository policy owners under DA-INV-005/006. Their explicit map
does not authorize new scopes or change operational rollout gates.

The wave pilot/recovery runbook is operational guidance linked from README;
canonical wave requirements and workflow gates remain authoritative.

Tooling policy, runtime checks and qualification map to tooling.md.
Expanded cohort evidence and its GET-only inspection entrypoint share that
owner; ordinary validation rejects unsupported evidence and runtime claims.
The ordinary repository checker validates the central contract as well as the
version template, so a Deno-only or unreviewed template cannot silently enter
normal verification. Registry qualification remains separate from offline tests.

The bounded PR-message renderer maps to reconciliation and profile requirements;
operational previews and real source snapshots remain untracked.

Completion policy, verifier and reusable workflow are mapped to notifications
and waves, with source-inventory isolation and explicit workflow wiring.

Tooling CI, provenance and refresh modules map to DA-TOOL-005/006 in the tooling
chapter; selectors and source evidence grant no write or portability authority.

Publication verifier/transport/source observation and its policy map to
publications.md. The reviewed Node runtime, owned setup-gh standard CLI pin and bundled
public trust data do not change package manifests, lockfiles or advisory
approval bindings. Public immutable crypto fixtures are test inputs, never
operational snapshots or production fallback evidence.

Shared canonical-intake preparation and its immutable-source filesystem adapter
map to release intent and consumer integration. Declarative source opt-ins add
only exact reviewed canonical output paths; no executable consumer code or
blanket main specification exemption is introduced.
Workspace policy/fact/lock and bounded digest-slot formatting preparation share
that mapping; the feature-specific slot module retains the existing public
renderer export and grants no formatter, hook or output authority. Normal
admission retains the separate dependency-wave/release-intent mapping.

The independent canonical development admission module maps to dependency waves
and release intent. Its source-policy byte binding remains an internal inventory
contract; Maintenance report and durable state schemas remain unchanged.

The channel policy/projection and static publisher reader map to publications
and waves. Only source-reviewed cohort coordinates/scopes are committed; live
proofs and operational artifacts remain ignored and outside public book uploads.

The completion observer feature module maps only to its existing notification
and wave owners. Adding `src/completion-observers.mjs` does not introduce a
catch-all protected-path exemption; DA-NOT-004 keeps held and excluded-source
behavior explicit while preserving every dependency-write gate.

The separate default-empty SDK scope policy is checked alongside existing
artifact policy before planning/configuration. DA-WAVE-009 maps scoped admission
to wave/policy owners; its data grants no audit decision, source qualification,
phase change or broad private dependency writer. Independent source guards and
all ordinary candidate checks remain mandatory.

The specification path map covers candidate-graph admission, disposable resolved-candidate verification and read-only queue-health projection; their regression fixtures remain evidence, not policy authority.
