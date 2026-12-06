# Plan

Delete the wired-hook parts of the `Check docs/` step.

## Surfaces touched

- `.github/workflows/_reusable-node-ci.yml`: the `docs_owed` description, its allowlist, the inline `MANIFEST` and the wired-hook check. Callers see it once `v1` moves to the release that carries it.
- `test/node-ci.test.js`: the wired-hook cases go; the manifest test names four templates.
- `README.md`: the `docs_owed` example.
