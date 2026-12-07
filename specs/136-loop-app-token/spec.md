# Spec: The reusable Evaluator gate mints the loop App's token

Issue: [#136](https://github.com/chrisgriffin/workflows/issues/136). Every fleet repo's stub moves to the App after this body (#137 for this repo's own).

## Success criteria

- [x] `_reusable-evaluator-gate.yml` declares `LOOP_APP_ID` and `LOOP_APP_PRIVATE_KEY`, mints the App token with `actions/create-github-app-token` pinned to a SHA, and passes it to `pr-loop-gate` as `ops-token` and `target-token`.
- [x] A caller that passes no App secrets still gates on its PATs and gets a `::warning::` naming the missing secrets.
- [x] **Runnable:** `npx jest test/workflows.test.js -t "mints the loop App's token"` passes (the work adds the test).
