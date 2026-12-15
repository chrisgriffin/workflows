# Plan

1. `repo-standard/check-workflows.mjs`, run by the action as `Check workflows are stubs`, fed by node-ci's `bespoke_workflows` input. Read by line (built-ins only): a job is two spaces in under `jobs:`; a job key `steps:`, or a `uses:` that is not a body here, fails. A listed file that is gone fails; `*` excuses all, for the operator.
2. New bodies: `_reusable-deploy-pages.yml` (build, upload, deploy) and `_reusable-metrics-snapshot.yml` (GA4 report to a payload branch, the push carrying its own credential).
3. node-ci `only_paths`: the scope step outputs `unrelated`, and every later step skips on it, so the job still reports its required check.
4. Release body: the publish moves to `actions/npm-publish` (skips a version already published; `npm_provenance`), and a `republish` job runs it on a by-hand dispatch from `main`.
