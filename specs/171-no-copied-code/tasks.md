# Tasks: workflows#171

- [x] T1 `test/workflow-file.js`, used by every suite that loaded a reusable workflow by hand.
- [x] T2 `test/stub-gh.js`, used by the groom and mention dispatch runners.
- [x] T3 Move #85's case into claude-mention.test.js's groom describe; remove groom-dispatch-access.test.js, whose other two cases were copies.
- [x] T4 `isolatedGit` in release-pr.test.js; `refusedSyncPr` in sync-main-to-develop.test.js.
- [x] T5 The runnable jscpd line exits 0; `npm run verify` is green.
