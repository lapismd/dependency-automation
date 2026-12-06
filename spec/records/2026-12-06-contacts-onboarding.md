# Contacts onboarding

`lapismd/lapis-plugin-contacts` publishes `@lapis-notes/lapis-plugin-contacts`
0.1.1 to npm through OIDC trusted publishing from its `CI and npm release`
workflow (`verify`, `Version packages` and `Publish and verify npm release`
jobs, environment `npm-production`). The dependency bot App installation already
covers the repository.

The operator-directed change follows the Docs and Tasks pattern:

- `config/repositories.json` adds the repository in phase `pilot` with no hold.
- `config/completions.json` registers CI (`442240354`) and Pages (`443114352`)
  by exact ID, path and supported events. Contacts has no separate version
  workflow and no source-owned completion caller yet.
- App readiness gains the one-repository read-only `lapis-plugin-contacts` choice.
- `scripts/prepare-consumer.mjs` treats Contacts' `ci.yml` publish job as the
  same verified-publish notification boundary as Docs and Tasks.

No global phase, schedule, exclusion, hold, advisory approval, channel cohort or
tooling cohort changes. No update or publication is admitted by this entry. The
source-owned `notify-dependencies` job in Contacts follows as a separate source PR
after this entry merges.
