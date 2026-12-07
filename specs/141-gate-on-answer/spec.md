# Spec: The gate starts when a Routine's answer lands

Issue: [#141](https://github.com/chrisgriffin/workflows/issues/141).

An Evaluator or Autofix answer waited up to 20 minutes for the deadline clock, because the Routine's dispatch of the gate is refused. The Routine writes its answer by editing the gate's run comment, and that edit is the Routine's own, not the Actions token's, so it fires `issue_comment` `edited`. The stub and the body start the gate on that edit and on no other comment edit. The clock stays the backstop.

## Success criteria

- [x] `.github/workflows/evaluator-gate.yml` subscribes to `issue_comment` types `[created, edited]`, and its `evaluator` job runs an `edited` event only for a comment on a PR whose body holds both `<!-- pr-run ` and `<!-- pr-answer `, so every other comment edit is a skipped job.
- [x] `_reusable-evaluator-gate.yml`'s `gate` job runs on that edit and resolves the PR from `github.event.issue.number`.
- [x] **Runnable:** `npx jest test/workflows.test.js -t "answered run"` passes.

## Out of scope

- The deadline clock: it stays as it is, the backstop for an answer whose edit started nothing.
