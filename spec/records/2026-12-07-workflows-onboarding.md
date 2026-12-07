# Workflows onboarding

`lapismd/lapis-plugin-workflows` owns `@lapis-notes/lapis-plugin-workflows`.
Its first version, 0.1.0, is about to be published by hand; npm has no
version yet. Its `CI` workflow ends in the `Version packages`, `Publish and
verify npm release` (job `publish`, environment `npm-production`) and
`Notify dependency consumers` jobs. The notification job already calls the
pinned `notify.yml` after a successful `publish`.

The operator-directed change follows the Contacts, Docs and Tasks pattern:

- `config/repositories.json` adds the repository in phase `pilot` with no hold.
- `config/completions.json` registers CI (`443812744`) and Pages (`443812746`)
  by exact ID, path and supported events. Workflows has no separate version
  workflow and no source-owned completion caller yet.
- App readiness gains the one-repository read-only `lapis-plugin-workflows`
  choice.
- `scripts/prepare-consumer.mjs` treats the `ci.yml` publish job as the same
  verified-publish notification boundary as Contacts, Docs and Tasks.

Consumers are derived from active workspace manifests, so no consumer edge is
recorded here. No global phase, schedule, exclusion, hold, advisory approval,
channel cohort or tooling cohort changes. No update or publication is admitted
by this entry. Dependency bot App coverage of the repository and its
`LAPIS_DEPENDENCY_APP_PRIVATE_KEY` secret are organization-owner prerequisites
confirmed separately through the read-only App readiness workflow.
