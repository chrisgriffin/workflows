# Spec: a merge runs only ops's conflict sweep for its repo

Issue: [#93](https://github.com/chrisgriffin/workflows/issues/93)

## Success Criteria

- `dispatch-sweep` dispatches `stale-grade-sweep.yml` on ops with `sweep_type=sweep-conflicts` and `sweep_repo` set to the calling repo, so a merge bills one scoped run of about a minute, not a full run of about three.
- No token still warns and exits 0; a failed dispatch still fails the step.
- **Runnable:** `npx jest test/dispatch-sweep.test.js` passes.
