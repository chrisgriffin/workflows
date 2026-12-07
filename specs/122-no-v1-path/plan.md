# Plan

- `pr-loop-gate`: `prs` required, its description and test naming no `v1` caller.
- Delete `.github/actions/dispatch-sweep/` and `test/dispatch-sweep.test.js`; the "no sweep dispatch" test pins the actions directory to `pr-loop-gate` and `repo-standard`, and no file under `.github/` (actions included) or the README naming `dispatch-sweep` or a sweep type.
- README § Versions (its merge order too) and the composite actions list, `CLAUDE.md`'s repo rule: no caller is on `v1`.

## Surfaces touched

- migration — contract only, last: 1. #124's PR (the generic stub); 2. each caller's stub PR, moving every stub to `@develop`, in one window with the operator's PR reconciler, which reads `GATE_PRS` and keeps no event fallback; 3. this PR, right after. Merged before 2, a `v1` Release PR, CI or merge-sweep body fails at the missing `dispatch-sweep` action.
- cost — none: no trigger, job or schedule changes.
