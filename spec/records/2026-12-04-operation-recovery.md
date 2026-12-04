# Exact-operation recovery assessment

The user requested an audit of current maintenance action items and in-app
actions for uncertain operations. Notes operation
`7229feaf51aeac3d22501560bafc289985823f89a4b75be55b3634e21cec743d`
originated in run 44891087721 and failed in Renovate with `lockfile-error` on
November 21. Two closed, unmerged compatibility PR branches remain, so the
existing empty-recovery boundary correctly refuses replay. Closing those PRs
did not retire their branches. Source-preparation scope and publication waits
remain separate gates.

The inventory now adds a bounded advisory assessment after ordinary planning.
It uses the actual existing recovery functions on cloned state, preserves exact
operation/source/run identity and hashes the resulting public report again.
The candidate ledger and admitted writer matrix are unchanged by assessment.
Private, missing, incomplete or inconsistent coordinates cannot produce advice.

One exact matching originating writer job may supply a fixed failure-stage
diagnosis. App access and credentials, advisory audit, source revalidation and
dependency update are distinct; raw logs and arbitrary job text are not copied
to reports. Historical App failure does not permanently prevent later recovery
after access is repaired; the UI offers read-only readiness verification and
warns that recovery eligibility does not prove writer access.

Missing Changesets onboarding and manifest/artifact publication verification
problems now have distinct remediation instead of a generic hold or advice to
republish existing versions. No source policy, rollout, protection, publication,
credential or installation gate is relaxed.

Regression commands:

- `node --test tests/wave-recovery.test.mjs`: missing module before (one failed
  test file); six cases pass after implementation.
- `node --test tests/wave-recovery.test.mjs tests/wave-writer-failure.test.mjs tests/attention.test.mjs`:
  twelve cases pass, including state/report immutability, incomplete/foreign
  evidence, failed origins, exact partial acceptance, branch de-duplication and
  ambiguous/foreign writer-job rejection.
- Existing planner/evidence plus new recovery and attention lane: 55 cases
  passed before the writer-stage tests were added.

The first full local `pnpm verify` passed format/source/pin checks but its test
lane hit ENOSPC while creating temporary fixtures (685/701, 16 failures). The
prior release already recorded 13 platform-dependent macOS failures; this run
is not evidence of unchanged failures because disk exhaustion introduced extra
failures. Hosted Linux qualification remains a required gate. Local specification
search uses the printed rg fallback because QMD's native ABI remains mismatched.
