# Database-backed automation admission

Implementation qualification in progress on 2026-12-05.

The shared policy is persisted with monotonic revisions and an actor-attributed
audit. Settings reads use database observations. Fresh repository administration
and CSRF are required to save. A signed, exact coordinator main-workflow OIDC
identity owns the read-only policy lease and applied-readiness observation.
New writes fail closed on policy outage or revision change. Existing source,
registry, CI, provenance, ownership and no-replay gates remain independent.

Focused server/model tests: 8 passing. Settings Storybook: 6 failures before
(label mismatch and search identity), 8 passing after. Full Storybook: 261
passing; hosted acceptance: 4 passing; Pages/PWA migration: 3 passing.
Full validation and production application remain pending. No screenshots or
visual baselines changed. Source preparation migration remains separate.
