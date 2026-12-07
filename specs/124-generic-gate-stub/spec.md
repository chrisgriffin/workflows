# Spec: The gate stub names no repo, and the releasing template says develop

Issue: [#124](https://github.com/chrisgriffin/workflows/issues/124). Part of the operator's accepted rebuild plan, which is the spec for this work (its decision 4).

## Success criteria

- [x] `.github/workflows/evaluator-gate.yml` names no repo, lists `edited` among its `pull_request` types, and a test renders a caller's copy from it by changing only its CI workflow names and adding a `TARGET_TOKEN` line.
- [x] README § Versions names the two lines of the stub that are a repo's own.
- [x] The `releasing.md` template's fixed block says the release stubs call the shared workflows at `develop`, and no template says `v1`.
- [x] **Runnable:** `! grep -rq "v1" .github/actions/repo-standard/templates && grep -q "edited," .github/workflows/evaluator-gate.yml` exits 0 (exits 1 on `develop` today).
