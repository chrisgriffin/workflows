# Spec: Publish to npm with trusted publishing, stored token as fallback

## Overview

The release workflow publishes an npm package with a stored token, `NPM_TOKEN`. npm plans to stop accepting direct publishes from such tokens on February 28, 2027, and a write token lasts 90 days at most in any case. npm also supports trusted publishing, where the run signs in with its own short-lived GitHub identity and stores no secret. The workflow should try that first and keep the stored token as the fallback while npm still takes one.

What npm documents, read 2026-12-26:

- [Trusted publishers](https://docs.npmjs.com/trusted-publishers): npm 11.5.1 and Node 22.14.0 or later, on a GitHub-hosted runner, with `id-token: write`. When a reusable workflow publishes, npm checks the calling workflow's filename, and both need the grant. The setting names owner, repository, workflow filename and an optional environment; `npm publish` has to be allowed on it. A new setting expires unless a publish uses it within 2 days.
- [npm trust](https://docs.npmjs.com/cli/v11/commands/npm-trust): the package must already exist.
- [npm's December 14, 2026 changelog](https://blog.github.com/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/): direct publishing with a token that bypasses two-factor authentication ends on February 28, 2027, the date npm is targeting, and npm expires those tokens then. It replaces the January 2027 date in npm's earlier notices.

## User scenarios

- A caller grants `id-token: write` and its package has a trusted publisher: published, no stored token read.
- The same caller, the setting missing, expired or wrong: published with `NPM_TOKEN`, with a warning giving npm's reason.
- The same with no `NPM_TOKEN`: the job fails with that reason.
- A package's first publish, which no trusted publisher can exist for: the second case.
- A caller on GitHub Packages, or without the grant: as today.

## Functional requirements

- FR1 Trusted publishing is tried only on the public npm registry and only with the grant.
- FR2 The trusted attempt never sees the stored token, so a green run without the warning proves the setting works.
- FR3 The fallback never uses the ID token to sign in, so a setting that signs in but may not publish cannot block it. Provenance still works.
- FR4 The trusted attempt is bounded in time.
- FR5 `GITHUB_TOKEN` is never sent to the public npm registry.

## Success criteria

- [x] When the caller publishes to the public npm registry and grants `id-token: write`, the publish tries trusted publishing first; when it goes through, the stored token is not used.
- [x] When trusted publishing fails and the caller passes `NPM_TOKEN`, the run publishes with that token, stays green, and carries a warning that says why trusted publishing failed. With no `NPM_TOKEN`, the job fails with that reason.
- [x] A version already on the registry counts as published on both routes, and a caller that publishes to GitHub Packages, or does not grant `id-token: write`, publishes as it does today.
- [x] The workflow's comments and input descriptions, the README and the tests describe that behavior and npm's February 28, 2027 date, and the README says what to enter on npmjs.com and what a package's first publish needs.
- [x] **Runnable:** `npx jest test/npm-publish.test.js 2>&1 | grep -qE "^Tests:.* [1-9][0-9]* passed"` exits 0. The work adds that file; it exits 1 on `develop` today.
