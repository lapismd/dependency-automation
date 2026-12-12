# Coordinator selector security

The exact frozen coordinator audit reports three moderate css-what advisories
through Renovate > node-html-parser > css-select 5.2.2 > css-what 6.2.2. The
coordinator correctly blocks repository writes. The affected parser accepts
structural delimiters and its nested parser/serializer exhaust the call stack.

Five focused tests exercise the actual installed Renovate dependency chain.
Before the change, four fail and the existing HTML selection case passes. A
scoped resolution consumes the published owning-package fix, css-what 8.1.0,
only under css-select 5.2.2. All five cases then pass: escaped delimiter round
trip, 10,000 nested parse levels, 10,000 nested serialization levels, installed
fixed floor and real HTML descendant/attribute/pseudo selection. The installed
pnpm audit then reports zero findings. This cross-major resolution is explicit
compatibility qualification, not an advisory approval or suppression.

All 14 focused selector, actual Renovate matcher/cleanup/logging and audit-gate
cases pass, as do formatter/syntax/workflow-pin checks, actionlint and three
specification lanes. The attempted full macOS run records 742 passes and 13
failures at unchanged native Linux x64 projection, canonical temporary-path and
pinned GitHub verifier prerequisites. That run does not qualify those Linux
boundaries; the existing final-head hosted suite remains required. Generated
configuration and read-only inventory qualification remain separate gates. No rollout phase, App scope,
credential boundary or repository-write permission is changed.
