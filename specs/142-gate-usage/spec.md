# Spec: the PR loop gate ends its log with its GitHub requests and the limit left

Issue: [workflows#142](https://github.com/chrisgriffin/workflows/issues/142), part of chrisgriffin/ops#3095

## Overview

The gate runs on the loop's hourly GitHub limit, and its log never says what it spent. The `pr-loop-gate` action points the gate at a usage file and ends with the gate's GitHub usage, pass or fail.

## Success criteria

- [x] **Runnable:** `npx jest test/workflows.test.js -t "ops#3095"` passes: the gate step has `GITHUB_USAGE_FILE`, and the action's last step, `if: always()`, prints the gate's usage.
- [x] Before ops `develop` has `fleet/github-usage.mjs`, or after a failed checkout, the last step prints nothing and does not fail.
