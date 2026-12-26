# Spec: The merge-back checks again when develop moves, and never pushes a mixed file

## Overview

`_reusable-sync-main-to-develop.yml` tries its push once. When `develop` moved during the run, that push is refused and the workflow opens a PR as if the ruleset had refused it. It also pushes a clean merge that mixes both sides of one file wherever the ruleset lets it. It checks again against the new `develop`, and gives a caller whose own GitHub App puts `main` back a few seconds to do so before it opens a PR.

## Success criteria

- [ ] A push refused because `develop` moved is redone against the new `develop`, never forced.
- [ ] When `main` reaches `develop` while the job runs, the job ends with no PR and no `sync/` branch.
- [ ] A merge that conflicts, or that mixes both sides inside one file, opens a PR for review and is never pushed to `develop`.
- [ ] A clean merge that `develop`'s ruleset keeps refusing still opens a PR.
- [ ] **Runnable:** `npx jest test/sync-main-to-develop.test.js -t "develop moved" 2>&1 | grep -qE "^Tests:.* [1-9][0-9]* passed"` exits 0. The work adds that test; it exits 1 on `develop` today.
