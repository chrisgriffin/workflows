# Spec: Pointers to `.agents/_conventions.md` name the laid docs that now hold its rules

Issue: #102

## Overview

The build loop no longer lays `_conventions.md`. Its rules now live in docs it does lay, but `CLAUDE.md` still names the retired one, so the pointer leads nowhere. It names `build.md`, `README.md` and `issue-filing.md` instead, the wording the other repos use.

## Success criteria

The issue's `Done means`, verbatim:

- [x] No live doc or comment in this repo names the retired conventions doc; each pointer names the laid doc that now holds the rule. Spec folders, which record history, are left as they are.
- [x] **Runnable:** `git grep -n "_conventions\.md" -- . ':!specs' ':!CHANGELOG.md'` prints nothing and exits 1.

## Out of scope

- Spec folders, ADRs and changelogs, which record history.
- Restating any fleet rule in `CLAUDE.md`.
