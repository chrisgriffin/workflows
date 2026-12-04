# Plan

`.github/actions/dispatch-sweep/action.yml`: the `gh workflow run` line adds `-f sweep_type=sweep-conflicts -f sweep_repo="$GITHUB_REPOSITORY"`. ops accepts both inputs once its side of the change declares them, and that side merges first: before it, ops refuses an input it does not declare.

## Surfaces touched

- `.github/actions/dispatch-sweep/action.yml`: its inputs are unchanged, so neither `_reusable-merge-sweep.yml` nor `_reusable-release-pr.yml`, nor any calling stub, changes; no `permissions:` or `secrets:` change.
- `test/dispatch-sweep.test.js`.
- cost: fewer billed minutes on ops, one scoped run per merge; nothing new runs.
