# Spec: fail a pull request that adds copied code

Issue: [#169](https://github.com/chrisgriffin/workflows/issues/169)

## Problem

The shared Node CI checks for unused code with Knip and has no check for copied code. A pull request can add a second copy of a block the repo already has and pass. Every repo that calls the gate also carries copies today, so a check on the whole repo would turn each one red until it was cleaned up.

## Success Criteria

- [ ] A pull request that adds a block of code copied from elsewhere in the repo, or adds the same block twice, fails the gate, and the error names both places.
- [ ] A copy already on the base branch never fails a pull request, including one that edits a line inside it.
- [ ] The check runs for every caller with no change to its stub, and skips on a push, a docs-only pull request and one outside `only_paths`.
- [ ] A caller turns it off for a job with one input, and the README says what the check covers.
- [ ] **Runnable:** `npx jest test/copied-code.test.js` exits 0 (the work adds that file; exits 1 today).

## Constraints

- No caller's stub changes, and no check name changes.
- The job's `permissions:` block stays as it is.

## Rollout

The check is on by default the day it merges. It only fails a copy the pull request itself adds, so the copies a repo already carries never turn its gate red.
