# Plan: every reusable workflow installs with npm 11

- `.github/actions/setup-npm/action.yml`: one composite step, `npm install --global "npm@$NPM_VERSION"`, `NPM_VERSION: "11"`. npm 11's `npm ci` installs lockfiles npm 10 or 11 wrote; npm 10's refuses npm 11's (weather-star#42).
- After setup-node, under the same `if:` as the install it serves: `_reusable-node-ci.yml` (`ci`), `_reusable-release-pr.yml` (`release-pr`), `_reusable-create-github-release.yml` (`release`, and `marketplace`, whose `npx` installs vsce and ovsx), and this repo's `build-check.yml` (local path). Every workflow job that sets up Node carries it; where the install is behind an `if:`, so is it, and a step outside that install (`release-pr`'s `/tmp/rp-tools` install and `npm version`, `release`'s `npm publish`) runs on setup-node's npm, which reads no caller lockfile. `pr-loop-gate` is a composite action, not a reusable workflow: it runs `node` on ops's gate script and installs nothing, so it is left; adding it would cost every gate run an npm download for no install.
- `test/setup-npm.test.js` pins both, failing for any workflow job that sets up Node without the action; `test/workflows.test.js`'s action list gains `setup-npm`; README § Composite actions names it.

## Surfaces touched

- Every caller of the three bodies runs npm 11 on its next run, with no stub change.
- `- cost —` one `npm install --global` per installing job, about 5 s: under 1 billed minute a month across the fleet.
