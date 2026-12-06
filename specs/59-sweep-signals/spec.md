# Spec: target repos tell ops's sweep when a PR needs it

Issue: chrisgriffin/workflows#59

Spec: ops/specs/20261108-222510-event-driven-sweep. The sweep runs on the event instead of a 30-minute cron, so a PR that needs it is handled when the event happens, not up to half an hour later. Every sender uses the sweep's one entry point, a `workflow_dispatch` naming `sweep_type` (ops#2994), through `dispatch-sweep`. The gate script in ops sends a PR event and a pass (ops#2996); node-ci sends a red PR.

## Functional requirements

- **FR-1** `dispatch-sweep` takes `type` (default `sweep-conflicts`) and an optional `pr`, passed as env, never interpolated into the shell.
- **FR-2** `pr-loop-gate` passes `ops-token` to the gate script as `OPS_TOKEN`.
- **FR-3** `_reusable-node-ci.yml` takes an optional `OPS_GH_TOKEN` secret and sends `sweep-red-ci` for the PR when the CI job failed or timed out on a `pull_request` event, from a separate job that `needs:` it, so the signal leaves only once that job's check has completed. (Was "as its last step": a step runs while its own job's check is still in progress, and the sweep drops a PR with a required check still running, so the signal never reached it; Evaluator round 0.)

## Success criteria

- [x] `dispatch-sweep` takes a `type` (default `sweep-conflicts`) and an optional `pr`, and `pr-loop-gate` passes the ops token to the gate script as `OPS_TOKEN`.
- [x] `_reusable-node-ci.yml` sends `sweep-red-ci` for the PR when its CI job fails on a `pull_request` event, with the optional `OPS_GH_TOKEN` secret.
- [x] **Runnable:** `npx jest test/dispatch-sweep.test.js test/node-ci.test.js test/workflows.test.js` passes, and fails if either signal is removed.
