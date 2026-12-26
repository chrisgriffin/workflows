# Spec: The restated-rules check knows the read-only rule in vault.md

## Overview

`rules.json` lists the shared rules that have one home, and the repo-standard check fails a `CLAUDE.md` that restates one. The read-only rule in the shared `vault.md` has no row, so a copy of it passed CI.

## User scenarios

- A pull request that copies the rule into a `CLAUDE.md` fails `build / ci`, naming the home.
- A doc that links to the home passes.

## Success criteria

- [x] `rules.json` has a row for the read-only rule, with `shared/agents/vault.md` as its home, and its pattern matches the home's wording and the known copy.
- [x] A doc that only links to `vault.md` passes.
- [x] **Runnable:** `jq -e 'any(.[]; .home == "shared/agents/vault.md")' .github/actions/repo-standard/rules.json` exits 0. It exits 1 on `develop` today.
