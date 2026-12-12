# Plan: every reusable workflow installs with npm 11

- `.github/actions/setup-npm/action.yml`: one composite step, `npm install --global "npm@$NPM_VERSION"`, `NPM_VERSION: "11"`. npm 11's `npm ci` installs lockfiles npm 10 or 11 wrote; npm 10's refuses npm 11's (weather-star#42).
- After setup-node and before the install, under the install's own `if:`: `_reusable-node-ci.yml` (`ci`), `_reusable-release-pr.yml` (`release-pr`), `_reusable-create-github-release.yml` (`release`), and this repo's `build-check.yml` (local path). `marketplace` and `pr-loop-gate` install nothing of a repo's and are left.
- `test/setup-npm.test.js` pins both; `test/workflows.test.js`'s action list gains `setup-npm`; README § Composite actions names it.

## Surfaces touched

- Every caller of the three bodies runs npm 11 on its next run, with no stub change.
- `- cost —` one `npm install --global` per installing job, about 5 s: under 1 billed minute a month across the fleet.
