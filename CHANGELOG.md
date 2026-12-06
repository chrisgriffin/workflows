# Changelog

Every release of the fleet's shared workflows. Each entry is generated from the conventional-commit history by the release PR; a caller pinned to the floating `v1` tag receives every entry under that major on merge.

## [1.10.1](https://github.com/chrisgriffin/workflows/compare/v1.10.0...v1.10.1) (2026-12-06)

## [1.10.0](https://github.com/chrisgriffin/workflows/compare/v1.9.5...v1.10.0) (2026-12-06)

### Features

- **sweep:** target repos tell ops's sweep when a PR needs it ([682acfa](https://github.com/chrisgriffin/workflows/commit/682acfa8307a46696fe8185afe75bc513a7b0ec4)), closes [#59](https://github.com/chrisgriffin/workflows/issues/59)

### Bug Fixes

- **node-ci:** send the red-CI signal from a job that waits for ci ([185f0eb](https://github.com/chrisgriffin/workflows/commit/185f0ebeb7948a2240e10fdde9aac04721e2c711))

### Documentation

- **sweep:** describe the operator repo without naming it in public prose ([d596f9b](https://github.com/chrisgriffin/workflows/commit/d596f9b14faca8696eae6a7990e4371c25084d82))

## [1.9.5](https://github.com/chrisgriffin/workflows/compare/v1.9.4...v1.9.5) (2026-12-05)

### Bug Fixes

- **node-ci:** Check docs/ no longer holds a repo to a wired pr-form ([318ca0d](https://github.com/chrisgriffin/workflows/commit/318ca0d76bf1f63c27af0ffe7d6d3525f984963c)), closes [#111](https://github.com/chrisgriffin/workflows/issues/111)
- **node-ci:** let a caller keep the push-to-main run for PR-less jobs ([98b47e9](https://github.com/chrisgriffin/workflows/commit/98b47e97d70072096994ed56a2dfe43c178e6c4c))
- **node-ci:** skip the push that lands a release on main ([879be64](https://github.com/chrisgriffin/workflows/commit/879be642ece3a1dfe090194aeffb07ea2dd37b92)), closes [#108](https://github.com/chrisgriffin/workflows/issues/108)

## [1.9.4](https://github.com/chrisgriffin/workflows/compare/v1.9.3...v1.9.4) (2026-12-05)

### Bug Fixes

- **node-ci:** the inline RULES copy carries the two new voice rules ([3cc9f0e](https://github.com/chrisgriffin/workflows/commit/3cc9f0ee3302f88451a69cf47261dc4ab8740098))

### Documentation

- **specs:** the spec's criterion matches the issue's wording ([d90ed54](https://github.com/chrisgriffin/workflows/commit/d90ed547f5a92dc3647196bcedc4f9a88bbe0c79))

## [1.9.3](https://github.com/chrisgriffin/workflows/compare/v1.9.2...v1.9.3) (2026-12-05)

### Bug Fixes

- **node-ci:** name each single-source rule's home after ops[#2934](https://github.com/chrisgriffin/workflows/issues/2934) ([0ac0046](https://github.com/chrisgriffin/workflows/commit/0ac0046b796b1493cd8661f53b94590439b5d583)), closes [#100](https://github.com/chrisgriffin/workflows/issues/100)

## [1.9.2](https://github.com/chrisgriffin/workflows/compare/v1.9.1...v1.9.2) (2026-12-03)

### Bug Fixes

- **dispatch-sweep:** a merge runs only ops's conflict sweep for its repo ([e37d9f1](https://github.com/chrisgriffin/workflows/commit/e37d9f1eb76d6c0600501ef36b945cccf01200a8)), closes [#93](https://github.com/chrisgriffin/workflows/issues/93)
- **release-pr:** dispatch ops's sweep last, so a failed dispatch never stops release/next ([1b27a14](https://github.com/chrisgriffin/workflows/commit/1b27a1440fb496b66b9f2044e235a9edb86f2b77)), closes [#97](https://github.com/chrisgriffin/workflows/issues/97)
- **release-pr:** dispatch the sweep on always(), so a cancelled run keeps it ([bc6ce04](https://github.com/chrisgriffin/workflows/commit/bc6ce04ab48ee45039ca70d99a239db86fe1b9aa))

### Documentation

- **dispatch-sweep:** full-run cost is about two minutes; README says the dispatch is scoped ([5f32cba](https://github.com/chrisgriffin/workflows/commit/5f32cbac3140f8b45b9419e8a73cfce029683994))

## [1.9.1](https://github.com/chrisgriffin/workflows/compare/v1.9.0...v1.9.1) (2026-12-03)

### Bug Fixes

- **mention:** retry a GitHub server error on the mention dispatch ([60d5233](https://github.com/chrisgriffin/workflows/commit/60d5233330311fa4b5e53b9ae0832e2ff58e3967))
- **mention:** retry the groom dispatch and transport errors too ([a6a446d](https://github.com/chrisgriffin/workflows/commit/a6a446deb175a7e514d68cee3050b37fe361397c))

## [1.9.0](https://github.com/chrisgriffin/workflows/compare/v1.8.0...v1.9.0) (2026-12-01)

### Features

- **claude-mention:** dispatch a groom run when an issue is opened ([2154868](https://github.com/chrisgriffin/workflows/commit/21548688c057ee061699fdc23ac5c1dd9ce6ffba)), closes [#78](https://github.com/chrisgriffin/workflows/issues/78)

### Bug Fixes

- **claude-mention:** fail the groom dispatch on any error, a 404 included ([6836e6d](https://github.com/chrisgriffin/workflows/commit/6836e6d32ba864ffaef6ad02d509cf075c966bb0))
- **claude-mention:** guard the groom dispatch and keep it past a failed reply ([6e81e1e](https://github.com/chrisgriffin/workflows/commit/6e81e1e76e64d00b5ffd0a6cfb75917605dcf11f))
- **dispatch-sweep:** warn and go on when no sweep token is set ([c906210](https://github.com/chrisgriffin/workflows/commit/c90621008f96f556b546c5b7532a0b6ec3b64b8d))

### Documentation

- **claude:** add a CLAUDE.md in the fleet's shared shape ([246750f](https://github.com/chrisgriffin/workflows/commit/246750f8beeb73a33a435386c46f52b6180c91d1))
- **claude:** allow the hotfix bump and add the spec folder ([7202cf9](https://github.com/chrisgriffin/workflows/commit/7202cf93005587c602615d6b9c05bd9045c895bc))
- **spec:** dispatch a groom run when an issue is opened ([934d5a8](https://github.com/chrisgriffin/workflows/commit/934d5a82dde90c0850eed160e34d919eb001370e))

### Build System

- **deps-dev:** bump cross-spawn from 7.0.6 to 7.1.2 ([ab68c23](https://github.com/chrisgriffin/workflows/commit/ab68c233d58edf0aa4a8252954c3e862e75b9b7e))
- **deps-dev:** bump glob from 14.0.4 to 14.0.7 ([91902d9](https://github.com/chrisgriffin/workflows/commit/91902d9ae848ba7846ec6844a0e7218a0ca9a4be))
- **deps-dev:** bump minimatch from 11.0.5 to 11.0.10 ([386cf89](https://github.com/chrisgriffin/workflows/commit/386cf896e94241bd17364bd109967751740344f2))

## [1.8.0](https://github.com/chrisgriffin/workflows/compare/v1.7.4...v1.8.0) (2026-11-28)

### Features

- **ci:** run Knip in the shared Node CI behind an opt-in input ([07e9a78](https://github.com/chrisgriffin/workflows/commit/07e9a78f458ec61246656bd3c2d6e5aa629a34ef))

### Bug Fixes

- **ci:** untick the rollout criteria and name the knip input in headers ([627e9b8](https://github.com/chrisgriffin/workflows/commit/627e9b859e204e151d04397b03a55d799791308d))

### Documentation

- **spec:** Run Knip in the shared Node CI ([00a002f](https://github.com/chrisgriffin/workflows/commit/00a002ffb57e2724b2dabb22ac230dec619422c6))
- **spec:** state the issue's Done means verbatim, rollout beside it ([19d68f7](https://github.com/chrisgriffin/workflows/commit/19d68f76d9af04feff1dbd464ea23c2d4370cd55))

## [1.7.4](https://github.com/chrisgriffin/workflows/compare/v1.7.3...v1.7.4) (2026-11-25)

### Bug Fixes

- **node-ci:** carry the new ADR-index and architecture template hashes in the docs manifest ([82fa57c](https://github.com/chrisgriffin/workflows/commit/82fa57c09daf6ca9a9c0074914adbf1a7ba002b7))

### Documentation

- **spec:** name the docs-manifest migration and its consumers in the plan ([8f81164](https://github.com/chrisgriffin/workflows/commit/8f81164125cf9f543a4523d3aa0867bbfd54b555))
- **spec:** the docs manifest carries the new ADR-index and architecture template hashes ([a89809f](https://github.com/chrisgriffin/workflows/commit/a89809fdc589f7282ad2484593c408a5583679ca))

## [1.7.3](https://github.com/chrisgriffin/workflows/compare/v1.7.2...v1.7.3) (2026-11-20)

### Bug Fixes

- **gate:** queue every waiting gate run, so none is cancelled ([a0a2ac6](https://github.com/chrisgriffin/workflows/commit/a0a2ac690312fd4d0d9cfba514c20722a88cac80)), closes [#66](https://github.com/chrisgriffin/workflows/issues/66)

### Reverts

- point the stub back at develop ([2704f48](https://github.com/chrisgriffin/workflows/commit/2704f487c7de3a87a93f2c99b9e5e7541fb3aaa8))

### Documentation

- **readme:** the gate queue holds up to 100 waiting runs, not every run ([dae60ce](https://github.com/chrisgriffin/workflows/commit/dae60cea470d0e4dac2e8ff15b19c59e437acae4))
- **spec:** record the actionlint ignore for workflows[#66](https://github.com/chrisgriffin/workflows/issues/66) ([b8c58e0](https://github.com/chrisgriffin/workflows/commit/b8c58e062c57d5e1cdcbf2fdf78df4229f9e584d))
- **spec:** success criteria and surfaces for workflows[#66](https://github.com/chrisgriffin/workflows/issues/66) ([8194f23](https://github.com/chrisgriffin/workflows/commit/8194f23403ab33b009664284ef97296829bb6c52))
- **spec:** the live check is this repo's own develop stub ([4b1d1b5](https://github.com/chrisgriffin/workflows/commit/4b1d1b57e26f81a17927d1b43330230677b7e7f4))

## [1.7.2](https://github.com/chrisgriffin/workflows/compare/v1.7.1...v1.7.2) (2026-11-14)

### Bug Fixes

- **node-ci:** carry the AI-tell single-source row in the inline RULES ([ee7685d](https://github.com/chrisgriffin/workflows/commit/ee7685dab2254580b787e6776a757512d2dae99d)), closes [#63](https://github.com/chrisgriffin/workflows/issues/63)

## [1.7.1](https://github.com/chrisgriffin/workflows/compare/v1.7.0...v1.7.1) (2026-11-09)

### Bug Fixes

- **release-pr:** warn when the release token cannot read its user ([74889dd](https://github.com/chrisgriffin/workflows/commit/74889dd44206fd699f6b1b035deb9379deb11554))
- **release-pr:** write the release commit as the token's account ([e674aa9](https://github.com/chrisgriffin/workflows/commit/e674aa9ac43cfd89a02c0fa330fc00c033b86d19)), closes [#60](https://github.com/chrisgriffin/workflows/issues/60)

## [1.7.0](https://github.com/chrisgriffin/workflows/compare/v1.6.1...v1.7.0) (2026-11-06)

### Features

- **release:** publish with the caller's NPM_TOKEN, falling back to GITHUB_TOKEN ([c9abae7](https://github.com/chrisgriffin/workflows/commit/c9abae7367e3387d2aa43237a96050193bc0bba4))

### Bug Fixes

- **ci:** a draft PR runs no Evaluator gate and no build / ci ([034fb07](https://github.com/chrisgriffin/workflows/commit/034fb07275961ca040189a4fa902b8bbc5a27ded)), closes [#48](https://github.com/chrisgriffin/workflows/issues/48)
- **ci:** let converted_to_draft through the draft skip ([f8bb8c4](https://github.com/chrisgriffin/workflows/commit/f8bb8c4d803f5a82eade961e712d6b32eb0ca7ac))
- **deps:** override glob and minimatch to their patched majors ([639ae34](https://github.com/chrisgriffin/workflows/commit/639ae34f14bc8a7a3f63d2fd2b093d080fdc9960))
- **evaluator-gate:** run one gate per PR at a time ([8746aa1](https://github.com/chrisgriffin/workflows/commit/8746aa19d7e3c89c106b65ff954d8a60c96eacbf))
- **release:** send NPM_TOKEN to the build step's installs too ([636d407](https://github.com/chrisgriffin/workflows/commit/636d407b6ee667208ddb374d3c5c3f0affc21c72))

### Documentation

- **evaluator-gate:** say what a superseded waiting run loses ([6cb0dca](https://github.com/chrisgriffin/workflows/commit/6cb0dca31492cb262ce9f0c6b090be085c44502d))
- **release:** correct the workflow comments that read narrower than the id-token grant ([bb2b799](https://github.com/chrisgriffin/workflows/commit/bb2b7991c258708452f328818367976609c2ec7f))
- **release:** say the Open VSX id-token grant reaches every step of the release run ([174e5ed](https://github.com/chrisgriffin/workflows/commit/174e5edb16229a1743a2119b9ddb36e3be5129ea))
- **spec:** Dependabot's minimatch security update fails on develop ([62825bc](https://github.com/chrisgriffin/workflows/commit/62825bc6a08d81474a2fa72e248b92d9f2bf6bc2))
- **spec:** narrow the minimatch cause to parents of affected copies ([5461cc4](https://github.com/chrisgriffin/workflows/commit/5461cc4f9e6c3108ce7d5bd4e1b0d2e66dd35ccb))
- **spec:** README says the Open VSX id-token grant reaches every step of the release run ([521bc37](https://github.com/chrisgriffin/workflows/commit/521bc37a3edb4aedc8f7361f2938a4e1bc1e5a26))
- **specs:** 48-draft-skip spec, plan and tasks ([eae1f57](https://github.com/chrisgriffin/workflows/commit/eae1f57616bc3d59aa7e118476aa2b966d8c3322))
- **spec:** the shared release workflow publishes to npmjs when a caller passes an NPM_TOKEN secret ([cecf4a0](https://github.com/chrisgriffin/workflows/commit/cecf4a093619ae9fb09a8fb5e91e2624a2ed950c))

## [1.6.1](https://github.com/chrisgriffin/workflows/compare/v1.6.0...v1.6.1) (2026-11-04)

### Bug Fixes

- **create-github-release:** read a publish back from the registry ([653784e](https://github.com/chrisgriffin/workflows/commit/653784e426ecb8b4883b201a6fa30f0a63b5be98))
- **create-github-release:** read one extension identity once per registry ([c07a9b7](https://github.com/chrisgriffin/workflows/commit/c07a9b7b93ab7ea0e730fc1077faf259d4941763))
- **node-ci:** carry the new releasing template hash in the docs manifest ([924e358](https://github.com/chrisgriffin/workflows/commit/924e358854f2e072a39021915bad9c1c5f0f7777))

### Documentation

- **spec:** the docs manifest carries the new releasing template hash ([9402d15](https://github.com/chrisgriffin/workflows/commit/9402d1570290e9b57b3a5d658ac227867964e9f7))
- **spec:** the merge order puts this PR and a v1 release first ([d8d0840](https://github.com/chrisgriffin/workflows/commit/d8d08400f2dd793ee3b6e91628cc410ae531b429))
- **spec:** the release job reads a publish back from the registry ([fe96e88](https://github.com/chrisgriffin/workflows/commit/fe96e885bb01686099781eb4c2164d2abca085ff))

## [1.6.0](https://github.com/chrisgriffin/workflows/compare/v1.5.0...v1.6.0) (2026-10-29)

### Features

- **evaluator-gate:** hand the gate a user token so it can resolve a review thread ([4eb6f6d](https://github.com/chrisgriffin/workflows/commit/4eb6f6dbb5285a8b51eb656116de136ef34dee47)), closes [#39](https://github.com/chrisgriffin/workflows/issues/39)

### Bug Fixes

- **evaluator-gate:** never hand the gate RELEASE_PR_TOKEN, and read the script with TARGET_TOKEN only in ops ([fc0656c](https://github.com/chrisgriffin/workflows/commit/fc0656cc8019e81848b086430237c1520459b5f9))
- **evaluator-gate:** say which writes use the user token and pin both secrets exactly ([51edd5a](https://github.com/chrisgriffin/workflows/commit/51edd5a0e0a053a88bdbb622555f60b8acc05e89))

### Documentation

- **evaluator-gate:** one path for a by-name target's user token, under the TARGET_TOKEN key ([67c7d0a](https://github.com/chrisgriffin/workflows/commit/67c7d0aba2c19fd1775b6eb0fe351389a523a2ab))
- **evaluator-gate:** TARGET_TOKEN is also where a named-secrets target passes its user token ([2814d4b](https://github.com/chrisgriffin/workflows/commit/2814d4ba64498725dc87b5af7447098b6ede024c))
- **spec:** fixed-string grep for the runnable line ([3b24e4c](https://github.com/chrisgriffin/workflows/commit/3b24e4c437e7d06bf89c5686c7d0b1c3169ec5c8))

## [1.5.0](https://github.com/chrisgriffin/workflows/compare/v1.4.0...v1.5.0) (2026-10-26)

### Features

- **release-pr:** a version_files input keeps manifests on the package version ([6769d43](https://github.com/chrisgriffin/workflows/commit/6769d4351a1d90bf04fd8eeaf4218d95ebe9e936)), closes [#34](https://github.com/chrisgriffin/workflows/issues/34)

### Bug Fixes

- **release-pr:** format CHANGELOG.md with a caller's packaged Prettier config ([d25b0b0](https://github.com/chrisgriffin/workflows/commit/d25b0b0544d12d285cca9d2ff1ff0240f7ae4ed0)), closes [#36](https://github.com/chrisgriffin/workflows/issues/36)

### Documentation

- **release-pr:** list version_files among the README's inputs ([b287e18](https://github.com/chrisgriffin/workflows/commit/b287e182ea6804c6710a3a695a6339ba215f95b3))

### Build System

- adopt the shared Prettier and ESLint configs ([e106d0f](https://github.com/chrisgriffin/workflows/commit/e106d0f059da82b53a4adf7ec901506849aa97c6))

## [1.4.0](https://github.com/chrisgriffin/workflows/compare/v1.3.0...v1.4.0) (2026-10-24)

### Features

- **release:** publish to Open VSX with trusted publishing ([f03c08f](https://github.com/chrisgriffin/workflows/commit/f03c08f0fb8237cc4c2c72dd05ab028d9fb44f08)), closes [#22](https://github.com/chrisgriffin/workflows/issues/22)

### Bug Fixes

- **release-pr:** start CHANGELOG.md on a repo's first release ([63f23d0](https://github.com/chrisgriffin/workflows/commit/63f23d06d9d741120fddc3af1e8a1b2020e69670)), closes [#27](https://github.com/chrisgriffin/workflows/issues/27)

### Documentation

- **readme:** name both ways the publish job reaches Open VSX ([755fb38](https://github.com/chrisgriffin/workflows/commit/755fb38e779e998f98ae1b7fea83b226edab0d4a))
- **spec:** mark the config re-run as the after-merge task ([5e58de2](https://github.com/chrisgriffin/workflows/commit/5e58de231eb2f4f068baf8e4faa729ddb28b4b2e))

## [1.3.0](https://github.com/chrisgriffin/workflows/compare/v1.2.0...v1.3.0) (2026-10-23)

### Features

- **release-pr:** let the caller's RELEASE_AS variable force the next version ([c7ef457](https://github.com/chrisgriffin/workflows/commit/c7ef457adf835ffe7d17e72d9392687237278731)), closes [#13](https://github.com/chrisgriffin/workflows/issues/13)

## [1.2.0](https://github.com/chrisgriffin/workflows/compare/v1.1.0...v1.2.0) (2026-10-22)

### Features

- **ci:** publish VS Code extensions to Open VSX on release ([a481b9d](https://github.com/chrisgriffin/workflows/commit/a481b9dc433da8089136638e6665702b964e5ce1)), closes [#18](https://github.com/chrisgriffin/workflows/issues/18)

### Bug Fixes

- **ci:** authenticate the release PR's fetches on a private caller ([15bdb37](https://github.com/chrisgriffin/workflows/commit/15bdb37f6f8918663104023da04f648369939e14))
- **ci:** let a re-run retry a failed Marketplace publish ([df0115c](https://github.com/chrisgriffin/workflows/commit/df0115c3be414e677fb9d29e5248f53035f8d2f1)), closes [#16](https://github.com/chrisgriffin/workflows/issues/16)

## 1.1.0 (2026-10-21)

### Features

- **ci:** host the fleet's reusable workflows and actions here ([4d3d4a9](https://github.com/chrisgriffin/workflows/commit/4d3d4a9eb19c696333b959680494f544e728c099))
- **ci:** release these workflows by version, with a floating v1 tag ([d0a80bc](https://github.com/chrisgriffin/workflows/commit/d0a80bce979942af781b377078126c3d5d39dfef))
- **ci:** run the fleet's own stubs on this repo ([681d821](https://github.com/chrisgriffin/workflows/commit/681d82118d5317a0a6f1d6e010e65504fa83b418))

### Bug Fixes

- **ci:** harden the release and publish paths for public callers ([9066e94](https://github.com/chrisgriffin/workflows/commit/9066e946c8dc50d698467e9ee02986b32cf32825))
- **ci:** keep inherit on this repo's own Evaluator stub until the declarations land ([cfe0a84](https://github.com/chrisgriffin/workflows/commit/cfe0a8467932e76ca36841060e5276065db0ba77))
- **ci:** name the CI job `build / ci` so the ruleset's required check exists ([aea39ad](https://github.com/chrisgriffin/workflows/commit/aea39ad6ee1c8520bea6fc4dc2b0db5bbbfebc29))
- **ci:** name the lint job ci so the check reports as build / ci ([eb2f85e](https://github.com/chrisgriffin/workflows/commit/eb2f85e9cc9d02b5c52101c5f01824b742a7d1e0))

### Documentation

- README names the operator drift check by its PR ([f88b46a](https://github.com/chrisgriffin/workflows/commit/f88b46a13b9ac299377c4b80de63cbe75c7091b6))
- README says the operator drift check lands with ops[#1690](https://github.com/chrisgriffin/workflows/issues/1690) ([e0be5b0](https://github.com/chrisgriffin/workflows/commit/e0be5b0b8ba282dc527a258651ccd3a5e6efc210))
- README stops naming a drift check that does not exist ([a60e56e](https://github.com/chrisgriffin/workflows/commit/a60e56e145f2b39742fc7832198ea0e44b2a17d9))
- **spec:** tick the paperwork tasks for 002 ([533ebf8](https://github.com/chrisgriffin/workflows/commit/533ebf81bec593dfa701f3462ffabac6871a5867))
- **spec:** tick the paperwork tasks for 003 ([2b508d5](https://github.com/chrisgriffin/workflows/commit/2b508d503d1b956fe380191e22a9549f02aa9413))
