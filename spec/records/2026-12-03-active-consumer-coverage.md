# Active Lapis dependency-update coverage

The user explicitly requested enabling updates across all active Lapis roots,
then explicitly selected exclusion of all seven existing monitoring exclusions.
A read-only current organization/root-manifest inventory found six additional
first-party npm consumers: Dependency Automation, Maintenance, Website, Terminal
Plugin, Beancount and Mobile. CI and Homebrew have no first-party npm edge;
.github, Workspace Bootstrap and Relay Forge Sandbox have no root npm manifest.
Those five retain monitoring rather than invented npm updates.

The explicit configuration enables 21 Lapis npm consumers plus the existing
JJ Store entry in the current pilot phase. Desktop loses only its blanket
configuration disable and held-observer exception; its private-runtime/source,
canonical preparation, ownership, publication, current-CI and exact artifact/scope
grants remain mandatory. Excluded roots stay held in every phase. Global schedule
and write settings are unchanged; no product release is authorized.

Two exact coverage/readiness regressions failed before configuration changes and
passed afterward. Read-only App installation qualification, current-source
inventory, hosted CI and normal live reconciliation remain required. The current
CLI token cannot inspect selected installation repositories (missing read:user),
so installation scope must be qualified using existing App credentials or the
operator's signed-in GitHub session without exposing any credential.

Local qualification: all 90 directly affected coverage, readiness, completion,
observer, monitoring and wave tests pass. The full macOS run recorded 14 failures:
the 13 already-documented Linux-only cases plus the old readiness-choice expected
list; the exact complete affected group passed after updating that explicit list.
The full-phase observer fixture remains independently exercised while the actual
Desktop registration asserts ordinary pilot callbacks and no observer exemption.
Source/format/spec checks and actionlint pass. The committed patched coordinator
preflight independently reports allowed=true and zero findings at package-source
5485769f6ba1affa84a322ca31e17c01479a57c5. No advisory exception was introduced.
