# Plan: workflows#169

1. A composite action, `.github/actions/copied-code/`, whose one script runs jscpd over the repo's code files and fails the copies the pull request adds.
2. A `jscpd` boolean input on `_reusable-node-ci.yml` (default `true`) and a `Copied code` step after Knip that calls the action on a pull request, skipped when the change is docs-only or outside `only_paths`.
3. Tests in `test/copied-code.test.js` run the script against git repos built in tmp, with the real jscpd from `node_modules`. `test/node-ci.test.js` holds the input and the step.
4. README: the input, and the action under Composite actions.

## Design

- `.github/actions/copied-code/action.yml` and `check-copies.mjs` are a new action beside `repo-standard`, the home of the checks this repo runs in a caller's checkout. It is not a fifth script inside `repo-standard`: that action runs before Node is set up, with the runner's own Node and no network, and on a docs-only pull request. This check needs `npx`, and a docs-only pull request skips it.
- Reused as is: jscpd, pinned to one exact version (rung 6 of build.md, a maintained tool). The base lookup is `check-docs.mjs`'s (`HEAD^1`, the first parent of the pull request's merge commit, which the body's `fetch-depth: 2` brings). The step's `if:` is the Knip step's, plus the pull-request test.
- Searched for a way to skip our own diff reading. jscpd has `--baseline-from-ref` with `--fail-on-new-clones`, which reports clones the base ref lacks. Tried on a throwaway repo at 5.4.3, it fails two cases this issue names: one edited line inside a copy already on the base splits it into two "new" clones, and a moved file is a "new" clone. So the script reads `git diff` itself: a copy counts when at least half the lines of one side are lines the pull request adds.
- `.gitattributes` `linguist-generated` marks a generated file, which is skipped. That is GitHub's own convention, so a repo states the fact in a file that already has a meaning. A repo's `.jscpd.json` is not read, and a line the pull request adds with a jscpd ignore marker fails, so nothing in a repo loosens the check.
- `test/tmp.js` holds the tmp-directory helper. The first draft of `test/copied-code.test.js` copied it from `test/node-ci.test.js`, the check named the copy when run on this branch, and both files now import the one helper. The other suites keep the copies they had.
- `jscpd` is a dev dependency here at the same version so the tests run the real tool. A test fails when the script's pin and `package.json` differ.

## Surfaces touched

- `_reusable-node-ci.yml` body: a new optional input with a default, a new step, the header comment's list of per-repo parts. No `permissions:` change, no secret added or removed, no check or job name changed. Every caller stub keeps working untouched, so no caller PR is needed to merge this.
- `test/node-ci.test.js`: the input and the step. `test/workflows.test.js`: the list of actions this repo holds.
- README: the node-ci inputs and Composite actions.
- `package.json` and the lockfile: the `jscpd` dev dependency.
- Shakedown (build.md step 6): the step calls the action at `@develop`, so its first run on a runner is a caller's next pull request after this merges. Before that, the script ran here against two callers' checkouts with the real `npx`, recorded in the PR body.
- cost — one step in a job that already runs, no new job or trigger. The scan measured 2 seconds on the largest calling repo (643 code files), plus the `npx` download.
