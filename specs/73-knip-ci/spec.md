# Spec: run Knip in the shared Node CI

Issue: [#73](https://github.com/chrisgriffin/workflows/issues/73)

## Problem

Unused files, exports and dependencies pile up in every repo, and nothing in the shared Node CI catches them. [Knip](https://knip.dev) is the stock tool that finds them; the shared CI should run it, not a script of ours.

## Success Criteria

- [ ] The shared Node CI (`_reusable-node-ci.yml`) runs Knip, pinned to one version, as a blocking step for every repo that calls it. Tracked in one issue per calling repo, each titled "Clear Knip findings and turn on the knip input" and listed in the PR body (for example chrisgriffin/config#16 and chrisgriffin/token-atlas#104): this PR adds the step behind a `knip` input that defaults to `false`, so it blocks a repo only once that repo's issue is done (see Rollout).
- [ ] Each calling repo is green on it: what Knip finds is deleted, and a real entry point Knip cannot see (a bin, a hook script, a workflow-run file) is declared in that repo's `knip.json`, the only per-repo file this adds. One PR per repo, merged before the step turns blocking for that repo. Tracked in one issue per calling repo, each titled "Clear Knip findings and turn on the knip input" and listed in the PR body (for example chrisgriffin/config#16 and chrisgriffin/token-atlas#104): this PR adds the step behind a `knip` input that defaults to `false`, so it blocks a repo only once that repo's issue is done (see Rollout).
- [x] No custom cruft script is added anywhere.
- [x] **Runnable:** `grep -c 'knip' .github/workflows/_reusable-node-ci.yml` prints `1` or more (it prints `0` on `develop`).

## Rollout

"Blocking for every repo that calls it" is reached repo by repo, so no repo goes red the day this merges: the step sits behind a `knip` boolean input that defaults to `false`, and each repo's cleanup PR sets it `true` once `npx knip@<version>` exits 0 there. One issue per calling repo owes that cleanup. Knip is the stock tool, used as is: no script, wrapper or report.
