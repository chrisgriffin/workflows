# Spec: The gate runs only on the plan's events, the CI body pastes nothing, and this repo cuts no releases

Issue: [#119](https://github.com/chrisgriffin/workflows/issues/119). Plan: the accepted [rebuild plan](https://github.com/chrisgriffin/czg-vault/blob/main/ADR/2026-12-06%20Rebuild%20ops%20around%20one%20client%20and%20two%20reconcilers%2C%20and%20delete%20what%20nothing%20reads.md), part 5 and decision 2; part of chrisgriffin/ops#3015. The plan is the spec for this work (its decision 4); this folder links it.

## Success criteria

- [x] The gate body acts on exactly a pull request event, a `workflow_dispatch` naming the PR, a finished CI run, the owner's `/autofix` on a PR and a push to `develop`, and hands the gate the PR numbers it resolved as `GATE_PRS`; no stub here listens for a loop comment edit.
- [x] `_reusable-node-ci.yml` carries no pasted copy: the CLAUDE.md rules, the docs templates and the docs check run as files of the `repo-standard` composite action, tested against fixtures and the real templates.
- [x] This repo cuts no release: its release, create-release and sync stubs and its CHANGELOG are gone, and `v1` stays where it is.
- [x] The README lists every caller change the registry generates and their order.
- [x] **Runnable:** `! ls .github/workflows/release-pr.yml .github/workflows/create-github-release.yml .github/workflows/sync-main-to-develop.yml 2>/dev/null && ! grep -qE "const (RULES|MANIFEST)" .github/workflows/_reusable-node-ci.yml` exits 0.
