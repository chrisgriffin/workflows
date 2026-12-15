# Spec: every caller's workflow file is a stub on a body here

Issue: [#162](https://github.com/chrisgriffin/workflows/issues/162)

## Success Criteria

- `check-workflows.mjs` fails a caller's workflow file with a job that is not a `uses:` call on a `_reusable-*.yml` here, unless `bespoke_workflows` lists it.
- `_reusable-deploy-pages.yml`, `_reusable-metrics-snapshot.yml`, `only_paths` on node-ci, and `npm_provenance` plus a by-hand `republish` on the release body cover what those repos' own workflows did.
- **Runnable:** `npx jest test/repo-standard.test.js test/node-ci.test.js test/create-github-release.test.js test/workflows.test.js` passes.
- `npm run verify` exits 0.
