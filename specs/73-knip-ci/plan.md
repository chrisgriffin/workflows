# Plan: workflows#73

1. Add a `knip` boolean input (default `false`) and one step after the repo's gate: `npx --yes knip@6.46.1`, run only when `inputs.knip` is true and the change is not docs-only.
2. Test in `test/node-ci.test.js`: the input exists and defaults to false, the step is pinned to one exact version, and it is gated on the input.
3. README: add `knip` to the node-ci inputs.

Rung 6 of build.md: Knip is the maintained tool, used as is. No wrapper, no report, no script. `knip.json` is Knip's own config and lives in each calling repo.

Pin: 6.46.1 (published 2026-11-18, ten days old; 6.49.0 is the newest). Bump by editing that one string.

## Surfaces touched

- `_reusable-node-ci.yml` body: a new optional input with a default, no `permissions:` change, no secret added or removed, no check or job name changed. Every caller stub (ops, chrisgriffin.io, design-delta, agentic-ds, workstation, resume-kit, cg-kit, weather-star, config, token-atlas, enumerated by content on each `develop`) keeps working untouched, so no caller PR is needed to merge this.
- Shakedown (build.md step 6): needs a run of a caller against this body on a branch; recorded in the PR body.
- README.
- cost — a Knip run measured 8 to 10 seconds locally on the two largest repos; billed as one minute per CI run, only in repos that opt in, none at merge.
