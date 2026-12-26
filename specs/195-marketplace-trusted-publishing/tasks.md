# Tasks: Publish to the VS Code Marketplace with trusted publishing

- [x] T001 `test/create-github-release.test.js`: trusted first, fallback with a warning, red with no token, duplicates on both routes, Open VSX unchanged. Red on `develop`.
- [x] T002 `_reusable-create-github-release.yml`: the `--oidc` attempt, the fallback, vsce 4.1.1, comments and descriptions.
- [x] T003 `README.md`: the policy, the fallback, the retirement date.
- [x] T004 Run the step's script with the real vsce 4.1.1 against a local stand-in for the Marketplace.
- [x] T005 `npm run verify` and `actionlint` clean.
- [ ] T006 (after merge) The caller's next release signs in with trusted publishing, or warns why not.
