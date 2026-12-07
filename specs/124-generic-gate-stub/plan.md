# Plan

- `.github/workflows/evaluator-gate.yml`: comments name no repo; `pull_request` adds `edited`, so a PR body edit re-gates, as the operator's own stub already did. The test renders a caller's copy (its CI names, a `TARGET_TOKEN` line) and checks nothing else differs.
- README § Versions: the caller-change list and its order (done by #121's merge) become § The stubs every caller carries, naming the stub's two repo-owned lines; the gate section points at the stub instead of copying its `on:` block.
- `templates/releasing.md`: the fixed block says the release stubs call the shared workflows at `develop`; a test fails any template naming `v1` or a pin.

## Surfaces touched

- migration — expand first, nothing breaks: every caller still on `@v1` reads its CI body's own inline manifest, so the new block hash reaches a repo only when its CI stub moves to `@develop`, in the caller PR that also re-syncs its `docs/releasing.md` (the four repos that owe it). This merges before those PRs.
- cost — the stub's `edited` type adds one short gate run per PR body edit here.
