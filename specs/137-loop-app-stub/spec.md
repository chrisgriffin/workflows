# Spec: This repo's gate stub passes the loop App's secrets

Issue: [#137](https://github.com/chrisgriffin/workflows/issues/137). It follows [#136](https://github.com/chrisgriffin/workflows/issues/136), the body that mints the App's token.

## Success criteria

- [x] `.github/workflows/evaluator-gate.yml` passes `EVALUATOR_FIRE_TOKEN`, `AUTOFIX_FIRE_TOKEN`, `LOOP_APP_ID` and `LOOP_APP_PRIVATE_KEY`, and no `OPS_GH_TOKEN`.
- [x] **Runnable:** `npx jest test/workflows.test.js -t "the stub every caller carries"` passes with the stub's last secret line `LOOP_APP_PRIVATE_KEY`.
