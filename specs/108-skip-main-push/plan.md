# Plan

Add a push-to-main clause to the `ci` job's `if:`, behind a `skip_main_push` input (default `true`) that a caller sets `false` on a job it runs only off a pull request; pin both in `test/node-ci.test.js`.

## Surfaces touched

- `.github/workflows/_reusable-node-ci.yml`: reaches the six callers when the next release moves `v1`.
- `test/node-ci.test.js`.
