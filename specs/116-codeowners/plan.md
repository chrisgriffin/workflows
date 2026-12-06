# Plan: CODEOWNERS gives the owner only the gate's workflows and action

## Approach

- `.github/CODEOWNERS`: one rule per guarded path, a header saying what the file is for, no `*`.
- `test/codeowners.test.js` (jest, no new dependency): every rule a literal path (no glob character, not `/`, so no spelling of the catch-all), every rule owned by `@chrisgriffin` alone, the file lists itself and the gate's three files, every listed path is tracked.

## Surfaces touched

- None beyond the two files: no workflow body, input or secret changes, so no caller stub moves. `build-check.yml` has no `docs_only_paths`, so the new test runs on every PR, this file's included.
- cost — none: one more jest suite in the existing job.
