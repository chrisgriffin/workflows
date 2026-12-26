# Plan: Publish to the VS Code Marketplace with trusted publishing

## Technical context

- `@vscode/vsce` 4.1.1 (`latest`) adds `--oidc`, needs Node 22, and never falls back to a token. `--packagePath` and `--skip-duplicate` behave as in 3.9.2 on both routes. The credential is acquired before the duplicate check, so a refused sign-in fails even for a version already published.
- Under GitHub Actions vsce prints its error as an escaped `::error::` line on stdout.
- The Marketplace's token endpoint answers a token it does not accept with 401 and a `userMessage`.
- The job already has the caller's ID-token request variables when it grants `id-token: write`; this file keeps no `permissions:` key.

## Design

1. One function publishes to the Marketplace: the `--oidc` attempt when the grant is there, then the stored token. It runs through the step's existing `publish_to`, so the registries stay independent and the read-back is unchanged.
2. The attempt's output is piped through `sed` (the `::error::` prefix becomes plain text) and kept, so the warning or error can quote the reason.
3. Tests drive the step's script with a stub vsce that can refuse `--oidc` and the token separately.

## Surfaces touched

- `_reusable-create-github-release.yml`: no input or secret added or removed. The one caller that publishes to the Marketplace grants `id-token: write` and passes `VSCE_PAT`. Every other caller passes no `marketplace_packages`, so the job never starts.
- `README.md` § `_reusable-create-github-release.yml`.
