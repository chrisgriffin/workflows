# Plan

Add a push-to-main clause to the `ci` job's `if:`; pin it in `test/node-ci.test.js`.

## Surfaces touched

- `.github/workflows/_reusable-node-ci.yml`: reaches the six callers when the next release moves `v1`.
- `test/node-ci.test.js`.
