# Plan

The `npm-publish` composite action already holds the one publish that the release job and the by-hand retry share, so both routes go there.

## Design

- `.github/actions/npm-publish/action.yml`: a `registry` input. A first step decides whether trusted publishing applies (public npm registry, and the runner's ID-token request URL is set). When it does, `setup-npm` puts npm 11 on the path (Node 22 bundles npm 10, which has no trusted publishing) and the publish step tries with an empty stored token, then falls back.
- npm has its own silent fallback to a token. It is not enough: it hides the reason, and it does not cover a setting that signs in and is then refused the publish. So the action makes two separate attempts.
- The fallback sets `NPM_ID_TOKEN` to a value npm refuses, which npm reads ahead of the run's own ID token, so it signs in with the stored token. Unsetting the request variables instead would break `--provenance`.
- `.github/actions/setup-npm/action.yml`: a second call in one job does nothing. A caller with a `build_command` has already run it, and npm must never reinstall over itself (#157).
- `_reusable-create-github-release.yml`: passes `registry`. The token expression sends `GITHUB_TOKEN` to any registry but the public npm one, in the build step too, so a caller that later drops `NPM_TOKEN` can still install.
- Reused: the bounded trusted attempt and warning shape of the Marketplace job (#195), `setup-npm`.

## Edge cases

| Case                                          | Behavior                                                | Test        |
| --------------------------------------------- | ------------------------------------------------------- | ----------- |
| Trusted publish works                         | stored token unread, no warning                         | npm-publish |
| Sign-in refused, token stored                 | published with the token, one warning with npm's reason | npm-publish |
| Signed in, publish refused                    | the same                                                | npm-publish |
| Refused, no token                             | red, with the reason                                    | npm-publish |
| Both refused                                  | red                                                     | npm-publish |
| Trusted attempt stalls                        | cut off, then the token                                 | npm-publish |
| Trusted attempt fails after the upload landed | green, no second publish                                | npm-publish |
| Version already there                         | skipped before either route                             | npm-publish |
| GitHub Packages with the grant                | one publish with its token                              | npm-publish |
| No grant                                      | one publish with its token                              | npm-publish |
| `setup-npm` called twice                      | the second does nothing                                 | setup-npm   |

## Surfaces touched

- `README.md` — the release workflow's npm bullets, secrets, permissions, the composite actions list and § Tests
- `_reusable-create-github-release.yml` input and secret descriptions — what they say about npm and `NPM_TOKEN`
- Calling stubs — `chrisgriffin/design-delta` and `chrisgriffin/token-forge` add `id-token: write`; `chrisgriffin/agentic-ds` already grants it. One pull request each, for the docs that name the token too
