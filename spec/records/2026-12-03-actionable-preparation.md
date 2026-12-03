# Actionable preparation and publication ownership

DA-WAVE-002, DA-WAVE-008 and DA-REL-004/005 retain all admission and source-bound
preparation gates. Denied edges now retain package/version/manifest coordinates,
verified policy scope and a reviewed source PR as their next step. Invalid policy
bytes request recollection/repair. Breaking changes retain manual compatibility
review even when outside policy. The presentation evaluator grants no authority.

Publication presentation attaches only a unique public package owner from the
current inventory and preserves durable receipts. Unknown ownership stays absent.

Regression: `unsupported preparation explains the package, source scope and
concrete next step without admitting it` failed once before the producer fix
and passed afterward. Schema2 tests cover excluded packages/manifests, breaking
versions, stale digests and nonmutation; publication-owner regression failed once
before the projection and passed afterward.

Local macOS full-suite qualification on the initial checkout recorded 666 passes
and 13 failures in Linux-only verifier/native projection lanes. Representative
failures reproduced with unchanged source in an isolated copy; final Linux CI
remains required. Read-only inventory completed with writes disabled and zero
coverage holds; its 24 audit findings remain denied and no policy was changed.
