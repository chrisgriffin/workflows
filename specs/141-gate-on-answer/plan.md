# Plan: The gate starts when a Routine's answer lands

1. The stub adds `edited` to `issue_comment` and a job-level `if:` that lets an edit through only on a PR with both markers in the comment body; every other event passes to the body unchanged.
2. The body's `issue_comment` clause takes either the owner's `/autofix` on create or that edit. The resolve step already reads the PR from `github.event.issue.number`, and the concurrency group keys on it.
3. Tests evaluate both `if:` expressions against events, with a small evaluator of the expression subset the gate uses, and run the resolve step for the edit.

No loop: the gate's own writes use the Actions token, which starts no workflow, and a run comment the gate marks refused holds no answer.
