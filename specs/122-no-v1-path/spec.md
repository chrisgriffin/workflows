# Spec: Nothing here keeps a path for a v1 caller

Issue: [#122](https://github.com/chrisgriffin/workflows/issues/122). Part of the operator's accepted rebuild plan, which is the spec for this work (its decision 4).

## Success criteria

- [x] `pr-loop-gate` requires `prs`, and no description, comment or test here keeps a path for a `v1` caller.
- [x] `.github/actions/dispatch-sweep/` and its test are gone, and nothing here names `sweep-conflicts` or `sweep-red-ci`.
- [x] **Runnable:** `! test -e .github/actions/dispatch-sweep && ! git grep -qE "sweep-conflicts|sweep-red-ci" -- .github README.md` exits 0 (exits 1 on `develop` today).
