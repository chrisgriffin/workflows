# Spec: every reusable workflow installs with npm 11

Issue: [#151](https://github.com/chrisgriffin/workflows/issues/151)

## Success Criteria

1. A composite action in this repo is the one place the fleet's npm version is written.
2. Every reusable workflow that installs dependencies runs that npm before its install.
3. A test fails when a reusable workflow sets up Node without that action.

- **Runnable:** `npx jest test/setup-npm.test.js` passes.
