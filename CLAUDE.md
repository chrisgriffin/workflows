# Claude Instructions — workflows

The reusable GitHub Actions workflows and composite actions every repo in the
fleet calls, public so a public caller can use them.
How it works, for a person: [`README.md`](README.md).

The fleet rules (spec, branch, commit, PR, and how a CI stub on [chrisgriffin/workflows](https://github.com/chrisgriffin/workflows) couples to check names and rulesets) are the fleet's shared `build.md`, `README.md` and `issue-filing.md`, laid as `.agents/` where the build loop runs; this file never restates them.

## Verify gate

`npm run verify`; run it before opening a PR. CI's `build / ci`
(`.github/workflows/build-check.yml`) also runs actionlint, with shellcheck
over every `run:` block, on every workflow first.

## Integration branch

`develop`, and it is live: nothing here is released, and callers use
`@develop`. How: [`README.md`](README.md) § Versions.

## Repo rules

- Every stub calls `@develop`, so a body is gated by what it ships before it
  ships it; no caller is on `v1`, and nothing here keeps a path for it.
- Every GitHub-owned action is pinned to a full commit SHA with its version in
  a trailing comment; bump the SHA and the comment together.
