# Spec: remove every copied block of code jscpd finds

Issue: [#171](https://github.com/chrisgriffin/workflows/issues/171)

## Problem

`develop` carries copied blocks of code, all in `test/`, counted by jscpd 5.4.3 at its default threshold. The gate's copied-code check (#170) fails only a copy a pull request adds, so these stay until they are removed.

## Success Criteria

- [x] No block of code in the repo is a copy of another: the command below finds none.
- [x] Each copy becomes one shared piece that both places use, never a catch-all file.
- [x] No test is deleted or weakened to remove a copy.
- [x] **Runnable:** `npx --yes jscpd@5.4.3 --silent --threshold 0 $(git ls-files '*.js' '*.mjs' '*.cjs' '*.jsx' '*.ts' '*.tsx' '*.css' '*.scss' '*.sh' '*.zsh' '*.py' ':!specs' ':!.specify' ':!**/fixtures/**' ':!**/__snapshots__/**' ':!public' ':!**/public/**' ':!*.d.ts' ':!*.min.*')` exits 0 (exits 1 today).

## Constraints

- No jscpd ignore marker and no `.jscpd.json` hides a copy.
- Behavior does not change.
