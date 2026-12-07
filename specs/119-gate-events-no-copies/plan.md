# Plan

- `.github/actions/repo-standard/`: `rules.json` (ops `repo/single-source.json`, moved), `templates/` (ops `shared/docs/`, moved), `docs.mjs` (manifest computed from the templates, so no hash is stored), `check-claude-md.mjs`, `check-docs.mjs` (directory rule included), `sync-docs.mjs`. `_reusable-node-ci.yml` calls it at `develop`. Proved equal to the inline copies at `e558418`: the computed manifest and the rules match byte for byte.
- `_reusable-evaluator-gate.yml`: a `gate` job for the four PR-naming events, resolving `GATE_PRS` in a tested step; a `fan-out` job that, on a push, dispatches the caller's stub once per open PR on that base, so each PR keeps its own concurrency group. `pr-loop-gate` passes `GATE_PRS`; empty from a `v1` body, whose events ops still reads (the contract agreed with the operator's PR reconciler).
- The CI body's `red-ci-signal` job and the Release PR body's sweep dispatch go: a finished run and a push now run the gate in the caller. `_reusable-merge-sweep.yml` goes for the same reason. `dispatch-sweep` stays, because the frozen `v1` bodies run it at `develop`.
- Releases: delete this repo's three release stubs and `CHANGELOG.md`, drop `version` from `package.json`; the release bodies stay for the repos that ship.

## Surfaces touched

- Every caller is on `@v1`, which does not move, so none changes behavior when this merges. The changes the registry generates per caller are in `README.md` § Versions.
- migration: merges after the operator's PR reconciler. This repo's own gate stub runs the new body from the merge on.
