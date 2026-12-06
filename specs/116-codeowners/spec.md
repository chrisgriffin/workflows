# Spec: CODEOWNERS gives the owner only the gate's workflows and action

Issue: [#116](https://github.com/chrisgriffin/workflows/issues/116)

## Overview

`.github/CODEOWNERS` is `* @chrisgriffin`. The operator's merge lane now reads this file and holds a passing PR only if it changes a path the file gives the owner (the last matching pattern decides), so the catch-all holds every PR, docs and CI included.

## Success criteria

- [x] `.github/CODEOWNERS` has no `*` rule and gives `@chrisgriffin` only: itself, `.claude/settings.json`, `.github/workflows/evaluator-gate.yml`, `.github/workflows/_reusable-evaluator-gate.yml`, `.github/actions/pr-loop-gate/`, and `.github/workflows/_reusable-release-pr.yml` (it posts the required `Evaluator` status on release PRs); not `_reusable-node-ci.yml`, other CI, tests or docs.
- [x] A test in `test/` fails if the file regains `*`, names an owner other than `@chrisgriffin`, or stops listing itself.
- [x] **Runnable:** `npm run verify` passes.

## Out of scope

- The other fleet repos' CODEOWNERS: one PR each.
- The sweep bodies and actions, the CI body and the mention body: they read, post or schedule, and decide no grade or merge.
