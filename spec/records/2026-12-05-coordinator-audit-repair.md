# Coordinator advisory repair

Exact current audit: one low minimatch11.0.8 finding through Renovate and one
moderate glob6.0.4 finding through Renovate/Bunyan/mv/rimraf. The normal
registry override now selects minimatch11.0.10 throughout. Repeating the exact
audit removes the low finding and retains only the moderate legacy glob hold.

Latest official Renovate45.15.3 still depends on Bunyan1.8.15; Bunyan and mv
have no newer stable release that removes this legacy chain. Replacing glob6
with glob14 is an incompatible callback/API change and is not a safe automatic
override. No ignore, advisory approval or gate bypass is introduced.

The writer remains paused on the explicit remaining finding. Full check/test/
specification verification runs in GitHub CI; read-only inventory retains the
actual hold rather than claiming all repositories are operational.
