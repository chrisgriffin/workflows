# Plan

Generalize `dispatch-sweep`, pass `OPS_TOKEN` in `pr-loop-gate`, add the red-CI signal to node-ci as a `red-ci-signal` job that `needs: ci`.

## Surfaces touched

- `.github/actions/dispatch-sweep`: callers (Release PR, merge sweep) keep the conflict sweep by default.
- `.github/actions/pr-loop-gate`: pinned `@develop`, so every target's gate gets `OPS_TOKEN` at once; the gate script's own change makes it use it.
- `_reusable-node-ci.yml`: a stub that passes no `OPS_GH_TOKEN` gets a warning on a red PR, nothing else; each target's `build-check.yml` passes it in its own PR. Reaches targets through the `v1` tag at release.
