# Plan: workflows#171

The 7 clones on `develop`@94378c3, and the one home each becomes:

| Copy                                                                                                                                          | Home                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The path join and YAML load of a reusable workflow (claude-mention, claude-mention-dispatch, groom-dispatch-access, release-pr)               | `test/workflow-file.js`'s `readWorkflow(name)`                                                                                                                        |
| The stub `gh` and no-op `sleep` on PATH around a step's shell (claude-mention's groom runner, groom-dispatch-access, claude-mention-dispatch) | `test/stub-gh.js`'s `runWithStubGh(script, env, { answers, otherwise })`, its dirs made by `test/tmp.js` so they are removed                                          |
| groom-dispatch-access.test.js's success and missing-token cases, copies of the groom cases in claude-mention.test.js                          | the claude-mention cases, which assert the same and more; groom-dispatch-access's one own case (#85, the 404 on the workflow URL) moves beside them and the file goes |
| release-pr.test.js's isolated git env and runner, twice                                                                                       | `isolatedGit(repo)` in that file                                                                                                                                      |
| sync-main-to-develop.test.js's refused-clean-sync setup, twice                                                                                | `refusedSyncPr()` in that describe                                                                                                                                    |

Each helper serves one job; none is a catch-all.
