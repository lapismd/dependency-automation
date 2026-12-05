# Consistent compatible source admission

Live readiness exposed two early-admission gaps after workspace preparation
support landed: an existing exact workspace pin still rejected its compatible
patch, and a broad package policy let one manual upgrade block unrelated
compatible updates. Both exact regressions failed before implementation.

Admission now checks the same shared pinned identities and forward patch scope
as preparation. Per-package compatible cohorts exclude unrelated manual
upgrades while preserving their review holds. Mismatched source pins, importer
scope, policy digests, registry provenance, unsupported targets and waits remain
blocked. Full check/test/specification qualification runs in GitHub CI.
