# Coordinator audit prerequisite

The user's all-active-repository update request requires a writable coordinator.
The original frozen graph reported 24 findings: one critical, twenty high and
three moderate. Every finding had a published fix; no exception was appropriate.

Renovate moves within its pinned 44 major to 44.264.1, Minimatch to 11.0.10,
Cross Spawn 7 to 7.1.0 and Tar 7 to the explicit Tar 8.1.2 override. The unchanged
Node 24.15 and pnpm 10.34.5 runtime satisfies their declared Node requirements.
Frozen installation completed and the exact `pnpm audit --json` regression
changed from 24 findings to zero across every severity. Advisory approvals remain
empty. Hosted compatibility and source-bound preflight remain required before
writer activation; there is no audit bypass or publication authorization.

The installed native Renovate configuration test found one real schema mismatch:
dependency-dashboard options moved into an object. The coordinator adapter now
uses that actual schema with dashboard disabled; the exact test passed afterward.
The complete macOS suite then reported 670 passes and the same 13 Linux-only
verifier/native projection failures already reproduced on unchanged source.
Hosted Linux remains the compatibility gate; no assertions were weakened.
