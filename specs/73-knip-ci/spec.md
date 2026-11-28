# Spec: run Knip in the shared Node CI

Issue: [#73](https://github.com/chrisgriffin/workflows/issues/73)

## Problem

Unused files, exports and dependencies pile up in every repo, and nothing in the shared Node CI catches them. [Knip](https://knip.dev) is the stock tool that finds them; the shared CI should run it, not a script of ours.

## Success Criteria

- [ ] `_reusable-node-ci.yml` runs `npx knip@<exact version>` as a step, behind a `knip` boolean input. A caller that sets `knip: true` fails its PR when Knip exits non-zero.
- [ ] The input defaults to `false`, so no caller's CI changes until it opts in. The issue's "blocking for every repo" is reached repo by repo: each repo's cleanup PR flips its own input once `npx knip@<version>` exits 0 there. Flipping every repo at once would turn all ten red the day this merges.
- [ ] One issue per calling repo owes that cleanup (findings deleted, real entry points declared in the repo's `knip.json`, input set to `true`).
- [ ] No custom script, wrapper or report is added.
- [ ] **Runnable:** `grep -c 'knip' .github/workflows/_reusable-node-ci.yml` prints `1` or more (it prints `0` on `develop`).
