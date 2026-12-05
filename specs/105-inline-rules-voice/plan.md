# Plan: The inline RULES copy matches ops's single-source rules

## Technical context

- One line: the `const RULES = [...]` line in the "Budget CLAUDE.md" step, replaced by ops's `repo/single-source.json` at ops `develop` 59d55cd, mapped to `{ name, home, pattern, flags }` as ops's `compareInline` reads it.
- The test that fails when the copy drifts is ops's `repo/check-public-workflows.mjs`, which ops's `audit-refs.yml` runs daily; it cannot live here, because this repo cannot read ops.
- Callers pin `@v1`, so the fix reaches them when the next release moves `v1`.

## Surfaces touched

- `.github/workflows/_reusable-node-ci.yml`
- cost — none
