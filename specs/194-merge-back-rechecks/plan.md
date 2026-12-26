# Plan

One loop in the merge step: fetch, stop when `develop` holds `main`, merge onto the newest `develop`, look at the result, push. A refused push waits 5 seconds and goes round again, 6 tries, then the PR opens. A conflict or a mixed file opens the PR at once.

## Design

- none — the change edits the body and its test.

## Edge cases

- `develop` moves mid-run — the next round merges onto it. Test: test/sync-main-to-develop.test.js › develop moved mid-run
- `main` lands on `develop` mid-run — ends, no PR. Test: same file › main reached develop
- the ruleset refuses every push — a PR after the last try. Test: same file › opens a PR
- a mixed file with a push that would be allowed — a PR, no push. Test: same file › never pushed
- a conflict, on the first round or a later one — a PR with the markers. Test: same file › a conflict

## Surfaces touched

- README.md § `_reusable-sync-main-to-develop.yml` — what opens a PR
- the calling stubs — nothing: no input, secret or permission changes
