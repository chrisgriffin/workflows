# Plan

## Design

Removal only: the `jscpd` input and the Copied code step in `_reusable-node-ci.yml`, `.github/actions/copied-code/`, `test/copied-code.test.js`, the `jscpd` devDependency, and the README lines. `test/node-ci.test.js` pins the body's input list, so the input cannot come back unnoticed; `test/workflows.test.js` pins the actions directory.

## Surfaces touched

- Every caller of `_reusable-node-ci.yml` at `@develop`: no stub on `develop` passes `jscpd`, so none breaks. A stub that passes it (two open pull requests, held elsewhere) would fail to start, and is not to merge.
- cost — less: one jscpd scan per calling job per pull request is gone.
- migration — the contract half: it merges only after the operator's check, which this waits on.
