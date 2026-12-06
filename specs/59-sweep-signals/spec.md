# Spec: target repos tell ops's sweep when a PR needs it

Issue: chrisgriffin/workflows#59

Spec: ops/specs/20261108-222510-event-driven-sweep. The sweep runs on the event instead of a 30-minute cron (Chris, 2026-12-06: "I'd rather everything be event driven as much as possible rather than scheduled"). Every sender uses the sweep's one entry point, a `workflow_dispatch` naming `sweep_type` (ops#2994), through `dispatch-sweep`. The gate script in ops sends a PR event and a pass (ops#2996); node-ci sends a red PR.

## Functional requirements

- **FR-1** `dispatch-sweep` takes `type` (default `sweep-conflicts`) and an optional `pr`, passed as env, never interpolated into the shell.
- **FR-2** `pr-loop-gate` passes `ops-token` to the gate script as `OPS_TOKEN`.
- **FR-3** `_reusable-node-ci.yml` takes an optional `OPS_GH_TOKEN` secret and, as its last step, sends `sweep-red-ci` for the PR when the job failed on a `pull_request` event.

## Success criteria

- [x] `dispatch-sweep` takes a `type` (default `sweep-conflicts`) and an optional `pr`, and `pr-loop-gate` passes the ops token to the gate script as `OPS_TOKEN`.
- [x] `_reusable-node-ci.yml` sends `sweep-red-ci` for the PR when its CI job fails on a `pull_request` event, with the optional `OPS_GH_TOKEN` secret.
- [x] **Runnable:** `npx jest test/dispatch-sweep.test.js test/node-ci.test.js test/workflows.test.js` passes, and fails if either signal is removed.
