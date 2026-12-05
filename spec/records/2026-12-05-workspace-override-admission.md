# Exact workspace override intake

Tasks, Docs and Notebook retain exact source-owned Core pins. The schema2
preparer rejected their legitimate matched workspace patch as unsupported
settings. The two-case reproduction failed once before implementation and
passes both cases after the repair on Node24.15.0.

Normalize an existing exact selected override only when all selected registry
identities agree with it on each side. Existing admission, forward-patch,
manifest, lock and chapter checks still bind the candidate. Added, removed,
range-based, divergent and unrelated overrides remain visible scope failures.

Per the operator request, full checks and verification run in GitHub CI.
Source migrations and a genuine current-main candidate remain separate gates.
