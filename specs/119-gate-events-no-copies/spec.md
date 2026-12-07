# Spec: The gate runs only on the plan's events, the CI body pastes nothing, and this repo cuts no releases

Issue: [#119](https://github.com/chrisgriffin/workflows/issues/119). Plan: the operator's accepted rebuild plan, part 5 and decision 2. The plan is the spec for this work (its decision 4).

## Success criteria

- [x] The gate body acts on exactly a pull request event, a `workflow_dispatch` naming the PR (a Routine's answer, the deadline clock), a finished CI run, the owner's `/autofix` on a PR and a push to `develop`, hands the gate the PR numbers it resolved, and no stub here listens for a loop comment edit.
- [x] `_reusable-node-ci.yml` carries no pasted copy: the CLAUDE.md rules, the docs templates and the docs check run as files of one composite action, and a test runs those files against fixtures.
- [x] This repo cuts no release: its release PR, create-release and sync stubs and its CHANGELOG are gone, the release bodies still serve the repos that ship, and `v1` stays where it is so every caller on `@v1` runs unchanged until its stub moves to `@develop`.
- [x] The README lists every caller change the registry generates and the order they land in.
- [x] **Runnable:** `! ls .github/workflows/release-pr.yml .github/workflows/create-github-release.yml .github/workflows/sync-main-to-develop.yml 2>/dev/null && ! grep -qE "const (RULES|MANIFEST)" .github/workflows/_reusable-node-ci.yml` exits 0 (exits 1 on `develop` today).
