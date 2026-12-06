# Spec: the shared build skips the push that lands a release on main

Issue: chrisgriffin/workflows#108

Merging a release into `main` ran every caller's whole build again, on the tree the release PR's own run had just passed.

## Functional requirements

- **FR-1** `_reusable-node-ci.yml`'s `ci` job skips a push to `main`, inside the callee, beside the draft release PR skip (Chris, 2026-12-05).
- **FR-2** `test/node-ci.test.js` pins it.

## Success criteria

- [x] `_reusable-node-ci.yml`'s `ci` job skips a push to `main`, and still runs on every other push and on every ready pull request.
- [x] **Runnable:** `npx jest test/node-ci.test.js` passes, and fails if the push-to-main skip is removed.
