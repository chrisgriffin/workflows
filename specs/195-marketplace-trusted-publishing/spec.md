# Spec: Publish to the VS Code Marketplace with trusted publishing, stored token as fallback

## Overview

The `marketplace` job publishes with a stored Azure DevOps token, `VSCE_PAT`, which Microsoft retires on January 27, 2027. It tries trusted publishing first when the caller grants `id-token: write`, and falls back to the stored token while one is passed. Fixes #195.

## User scenarios

- The grant and a matching Marketplace policy: the run's ID token publishes; the stored token is never read.
- The grant, no matching policy, `VSCE_PAT` passed: the stored token publishes, the run is green, and a warning says why trusted publishing failed.
- The grant, no matching policy, no `VSCE_PAT`: the job is red with the reason; Open VSX still publishes.
- No grant: `VSCE_PAT` publishes as before; with neither, a notice says the Marketplace was skipped.

## Functional requirements

- FR-1: With the runner's ID-token request variables set, run `vsce publish --oidc --skip-duplicate --packagePath`, with neither stored token in its environment.
- FR-2: When that exits non-zero and `VSCE_PAT` is set, run `vsce publish --skip-duplicate --packagePath` with it, and emit one `::warning::` carrying vsce's own reason. vsce's `::error::` line does not become an error annotation on a green run.
- FR-3: When that exits non-zero and `VSCE_PAT` is empty, emit an `::error::` with the reason and count the Marketplace as failed.
- FR-4: vsce is pinned to one exact 4.x for both routes.
- FR-5: The Open VSX commands and their conditions do not change.

## Success criteria

- [x] When the caller grants `id-token: write`, the Marketplace publish tries trusted publishing first; when it goes through, the stored token is not used.
- [x] When trusted publishing fails and the caller passes `VSCE_PAT`, the run publishes with that token, stays green, and carries a warning that says why trusted publishing failed. With no `VSCE_PAT`, the job fails with that reason, and Open VSX is still published.
- [x] A version already on the Marketplace counts as published on both routes, and what the workflow does for Open VSX is unchanged.
- [x] The workflow's comments and input descriptions, the README and the tests describe that behavior and the January 27, 2027 date, and the README says how to create the Marketplace policy.
- [x] **Runnable:** `npx jest test/create-github-release.test.js -t "Marketplace trusted publishing" 2>&1 | grep -qE "^Tests:.* [1-9][0-9]* passed"` exits 0. The work adds that test; it exits 1 on `develop` today.
