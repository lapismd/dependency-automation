# Cross Spawn registry patch

A fresh read-only coordinator inventory found GHSA-w3gc-668g-rf8f at
`.>renovate>@yarnpkg/core>cross-spawn` version 7.1.0, with registry fix 7.1.1.
The finding correctly denied automated writes; no audit approval was added.

This separate follow-up updates the Cross Spawn 7 override to 7.1.1 and refreshes
the registry lockfile. Frozen installation, source/format checks, seven focused
audit/advisory cases and a fresh pnpm audit pass with zero vulnerabilities.
Native Renovate and full hosted Linux checks remain required on the pushed head.
