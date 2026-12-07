# Plan

The gate step gets `GITHUB_USAGE_FILE: ${{ runner.temp }}/github-usage.jsonl`, which ops's GitHub client appends to when the gate exits. A last step, `if: always()`, runs `node .pr-loop-gate/fleet/github-usage.mjs report` only when that file of the ops checkout exists.

## Surfaces touched

`.github/actions/pr-loop-gate/action.yml`, `test/workflows.test.js`.
