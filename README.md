# workflows

The reusable GitHub Actions workflows and composite actions every repo in the
fleet calls. Public, so a public caller can use them: GitHub refuses a
`uses:` of a reusable workflow or action hosted in a private repo from a
public one (verified live, chrisgriffin/ops#440).

A target commits only a thin trigger stub, the `on:` block plus one job that
`uses:` a workflow here at `@develop`, so a fix lands once here and every
caller runs it from its next event. Every workflow declares the
secrets it reads under `on.workflow_call.secrets`, and a stub passes each one
by name (`secrets:` with `${{ secrets.NAME }}` entries), never
`secrets: inherit`, so a workflow in another repo sees only what the stub
hands it; they are named here, never held here. The caller's `permissions:`
is the ceiling: a stub grants at least what the called job declares, or the
run fails at startup with zero jobs.

## Versions

Nothing here is released: `develop` is the live branch, and every caller
writes `@develop` (decision 2 of the accepted
[plan](https://github.com/chrisgriffin/czg-vault/blob/main/ADR/2026-12-06%20Rebuild%20ops%20around%20one%20client%20and%20two%20reconcilers%2C%20and%20delete%20what%20nothing%20reads.md),
[#119](https://github.com/chrisgriffin/workflows/issues/119)). The bodies
already ran scripts out of the operator at `develop` and both composite
actions at `develop`, so a tag pinned nothing but the YAML around them. A PR
here is therefore a whole change: it is live the moment it merges.

`v1` stays where the last release left it (`v1.10.0`), so a caller still
written `@v1` runs exactly what it ran before. The `v1` bodies call the
`pr-loop-gate` and `dispatch-sweep` actions at `develop`, so both keep
working for them until the last caller moves.

### The caller changes the registry generates

The operator's registry (part 2 of the plan) writes every caller's stubs. For
each repo it changes, in one PR per repo:

1. Every `uses:` of a body here moves from `@v1` to `@develop`.
2. `evaluator-gate.yml` listens on the gate's five events, exactly as this
   repo's own stub does: `pull_request` (as today; ops adds `edited`),
   `workflow_dispatch` with a required string input `pr`, `workflow_run`
   `completed` on every CI workflow of the repo, by its `name:` (`Build
Check` in most repos, `Build check` in ops, `CI` in design-delta, plus
   `Storybook Check` and `Init Check` where a repo has them; `build` here),
   `issue_comment` `created` only, and `push` to `develop`. It grants
   `actions: write` beside its four other scopes.
3. `release-pr.yml` passes `RELEASE_PR_TOKEN` (and `NODE_AUTH_TOKEN` where
   it did) only: the body no longer declares `OPS_GH_TOKEN` or
   `TARGET_TOKEN`, and a stub that passes an undeclared secret fails at
   startup.
4. Every `_reusable-node-ci.yml` call passes `NODE_AUTH_TOKEN` at most, for
   the same reason (none passes `OPS_GH_TOKEN` today).
5. workstation's `merge-sweep.yml` is deleted: the gate's `push` event does
   its job.
6. ops's own `release-pr.yml`, `create-github-release.yml` and
   `sync-main-to-develop.yml` are deleted, as here (decision 2).

The order: chrisgriffin/ops#3032 (the PR reconciler, which reads `GATE_PRS`
and still reads a `v1` body's events) merges first, then this repo's change,
then each repo's regenerated stubs. ops's own stub moves only in the ops PR
that deletes `compareInline()` from `repo/check-public-workflows.mjs` and its
copies of `repo/single-source.json`, `repo/check-docs.mjs`,
`repo/sync-docs.mjs` and `shared/docs/`, whose one home is now
`.github/actions/repo-standard/`: `compareInline()` reads the CI body at the
ref ops's stub calls, and at `develop` that body pastes nothing. When no stub
names `@v1`, the `dispatch-sweep` action and the reconciler's `v1` event
fallback go.

Every GitHub-owned action the bodies use is pinned to a full commit SHA with
its version in a trailing comment; bump the SHA and the comment together.

Why the caller side of each workflow looks the way it does (mirror jobs for a
ruleset's required check name, `ready_for_review` in a stub's trigger types,
where a security guard lives) is written once, in the operator's
`shared/agents/build.md` § Reusable workflows, which every target carries.

## `_reusable-node-ci.yml` — the CI gate

Checkout, Node, install, the repo's own gate chain. Also budgets `CLAUDE.md`,
holds `docs/` to the fleet standard, and runs only Prettier on a docs-only PR.

- Inputs: `run` (required: the gate chain), `node_version` (`22`),
  `install_command` (`npm ci`), `skip_draft` (`true`; the stub must then list
  `ready_for_review` in its `pull_request.types`), `skip_main_push` (`true`:
  a push to `main` skips, since the release PR's run already passed that
  tree; pass `false` on a job the stub runs only off a pull request, such as
  a Node version matrix, or it never runs at all), `claude_md_budget` (empty:
  not budgeted), `docs_owed` (empty: no templated doc owed), `docs_only_paths`
  (empty: every PR runs the full chain), `knip` (`false`; `true` runs Knip, pinned
  to one version, so unused code fails the PR: set it in the PR that clears
  the repo's findings, with real entry points declared in its `knip.json`).
- Secrets: `NODE_AUTH_TOKEN` (optional, for a private registry; falls back to
  `GITHUB_TOKEN`). A finished run starts the caller's Evaluator gate itself
  (`workflow_run`), so this body sends nothing anywhere.
- The `CLAUDE.md` budget and the `docs/` check are the `repo-standard`
  action's (§ Composite actions).
- The calling job grants `contents: read` and `packages: read`.

```yaml
jobs:
  call:
    permissions:
      contents: read
      packages: read
    uses: chrisgriffin/workflows/.github/workflows/_reusable-node-ci.yml@develop
    with:
      run: npm run verify
      claude_md_budget: "8500"
      docs_owed: adr-index architecture releasing testing
      docs_only_paths: docs/** .claude/** .github/CODEOWNERS
```

## `_reusable-evaluator-gate.yml` — the PR review loop's entry

Runs the gate script out of chrisgriffin/ops for the PRs an event names; it
writes the required `Evaluator` commit status and starts the Evaluator or
Autofix routine when a PR owes a run. Five events and no other: a
`pull_request` (from this repo, never a `release/` head, a draft only on
`converted_to_draft`), a `workflow_dispatch` naming `pr` (a Routine's answer,
the deadline clock), a finished CI run (`workflow_run`), the owner's
`/autofix` comment on a PR, and a `push` to the PRs' base, after which the
`fan-out` job dispatches the stub once for each open PR on that base. The
`gate` job hands the script the PRs as `GATE_PRS`. A pull request from a fork
is skipped, never failed. A PR's runs never overlap: a second one waits for
the first, so it sees the first's replies
([#42](https://github.com/chrisgriffin/workflows/issues/42)), and the group
queues up to 100 waiting runs, first in first out
([#66](https://github.com/chrisgriffin/workflows/issues/66)).

- Inputs: none.
- Secrets: `EVALUATOR_FIRE_TOKEN`, `AUTOFIX_FIRE_TOKEN`, `OPS_GH_TOKEN` (reads
  the gate script out of the operator repo, and the script starts its sweep
  for the PR's event with it, #59; `TARGET_TOKEN` in ops itself),
  and, optionally, `TARGET_TOKEN`: a `cgio-agent` PAT the gate replies on
  inline finding threads and resolves them with (ops#1919). Without it the
  thread stays open. Never pass an owner's token there: the gate would not
  know its reply as its own and would post it again on every run, and each
  reply would wake the `@claude` responder. The stub below passes the
  repo's `RELEASE_PR_TOKEN` under that key, which is right only where that
  secret holds the `cgio-agent` token; here and in token-atlas it holds the
  owner's until [#21](https://github.com/chrisgriffin/workflows/issues/21)
  resets it, so leave the line out there until then.
- The stub grants `actions: write` (the fan-out's dispatches),
  `contents: read`, `issues: write`, `pull-requests: write`,
  `statuses: write`, and listens on the five events:

```yaml
on:
  pull_request:
    types: [opened, reopened, ready_for_review, converted_to_draft, synchronize]
  workflow_dispatch:
    inputs:
      pr:
        description: The pull request to gate.
        required: true
        type: string
  workflow_run:
    workflows: [build]
    types: [completed]
  issue_comment:
    types: [created]
  push:
    branches: [develop]

jobs:
  evaluator:
    uses: chrisgriffin/workflows/.github/workflows/_reusable-evaluator-gate.yml@develop
    secrets:
      EVALUATOR_FIRE_TOKEN: ${{ secrets.EVALUATOR_FIRE_TOKEN }}
      AUTOFIX_FIRE_TOKEN: ${{ secrets.AUTOFIX_FIRE_TOKEN }}
      OPS_GH_TOKEN: ${{ secrets.OPS_GH_TOKEN }}
      TARGET_TOKEN: ${{ secrets.RELEASE_PR_TOKEN }}
```

## `_reusable-claude-mention.yml` — the `@claude` responder

Posts a ⏳ placeholder and dispatches the reply to the operator for a real
`@claude` mention by the repo's owner, a member or a collaborator, and for any
comment or review the owner writes. Any issue opened by the owner, a member or
a collaborator (cgio-agent included) also dispatches `groom-on-open.yml` on
the operator, with the same secret; it posts no placeholder and gets no reply
unless it mentions `@claude`. Anyone else gets nothing. Both dispatches
retry a GitHub server error (5xx) or a transport error with no HTTP status,
up to three tries; any other failure, a 4xx included, fails the run and names
the error.

- Inputs: `target` (required: the repo's overlay name in the operator).
- Secrets: `OPS_GH_TOKEN` (dispatches `mention.yml` and `groom-on-open.yml` on
  the operator; `TARGET_TOKEN` in the operator itself).
- The stub grants `issues: write` and `pull-requests: write`.

```yaml
jobs:
  dispatch:
    uses: chrisgriffin/workflows/.github/workflows/_reusable-claude-mention.yml@develop
    with:
      target: token-atlas
    secrets:
      OPS_GH_TOKEN: ${{ secrets.OPS_GH_TOKEN }}
```

## `_reusable-release-pr.yml` — the rolling release PR

On every push to `develop`, opens or refreshes the draft `release/next` PR
into `main`: computes the conventional-commit bump, splices the changelog,
and lists the shipping PRs.

- Inputs: `extra_build_command`, `extra_add_paths`, `extra_build_gate_command`
  (all empty: no extra build artifact in the release commit), and
  `version_files` (empty: space-separated JSON files whose `"version"` value
  is set in place to the new version and committed with the release; a file
  with no `"version"` fails the step; it installs nothing).
- Secrets: `RELEASE_PR_TOKEN` (a PAT, so the PR's checks fire; its account
  also authors the release commit, and a token that cannot read `/user`, an
  App installation token like `GITHUB_TOKEN`, leaves `github-actions[bot]`)
  and `NODE_AUTH_TOKEN` (optional).
- Variables: `RELEASE_AS` (optional), an Actions variable on the calling
  repo, set in its settings rather than by a commit: a plain `X.Y.Z` (say
  `1.0.0`, which a commit never reaches from `0.x`) becomes the next version
  when it is above the commit bump, and a malformed value fails the run.
  Leave it or delete it after the release ships; a value not above the
  current version is ignored.
- The stub grants `contents: write`, `pull-requests: write`, `statuses: write`.

```yaml
jobs:
  release-pr:
    permissions:
      contents: write
      pull-requests: write
      statuses: write
    uses: chrisgriffin/workflows/.github/workflows/_reusable-release-pr.yml@develop
    secrets:
      RELEASE_PR_TOKEN: ${{ secrets.RELEASE_PR_TOKEN }}
```

## `_reusable-create-github-release.yml` — the GitHub Release

When a `release/*` or `hotfix/*` PR merges into `main`: reads the version from
`package.json`, cuts that version's changelog section, creates the Release and
tag, and optionally attaches assets, publishes an npm package, or publishes a
VS Code extension to the Marketplace and Open VSX.

- Inputs: `node_version` (`22`), `build_command`, `release_assets`,
  `npm_registry_url`, `npm_scope` (`@chrisgriffin`), `marketplace_packages`
  (all but the first two defaults empty: the bare path), `floating_major_tag`
  (`false`; `true` also moves the `vX` tag onto the release, for a repo
  other repos `uses:` by tag).
- Secrets: `NPM_TOKEN` (only with `npm_registry_url`: the public npm
  registry needs it, GitHub Packages does not), `VSCE_PAT` and `OVSX_PAT`
  (only with `marketplace_packages`; `OVSX_PAT` not with trusted publishing,
  below). All optional, passed by name.
- The stub grants `contents: write` (`packages: write` to publish to GitHub
  Packages).
- The npm publish runs in the release job, right after the Release is
  created, against `npm_registry_url`. It authenticates with `NPM_TOKEN`
  when the caller passed one, else with the automatic `GITHUB_TOKEN`, which
  GitHub Packages accepts and the public npm registry (`https://registry.npmjs.org`)
  does not: a caller publishing there passes `NPM_TOKEN` from its own
  repository secret, as the stub below passes `VSCE_PAT`.
- Publishing is its own job, after the release: it downloads the Release's
  assets matching `marketplace_packages` and publishes them to each registry
  it can publish to: the Marketplace with `VSCE_PAT`, Open VSX with
  `OVSX_PAT` or trusted publishing, with `vsce publish --skip-duplicate` and
  `ovsx publish --skip-duplicate`. A registry with no way to publish is
  skipped with a notice; the two are independent, and the job fails if either publish
  failed. A failed publish is retried by re-running the run; the job reads
  the `.vsix` back off the Release, which already exists, and a version
  already on a registry counts as published.
- After publishing, the job asks each registry it published to for that
  version on its public read API, and its log names the registry, the
  namespace and the version. A registry takes time to show a new version, so
  it asks up to 20 times, 30 seconds apart, about ten minutes. Then the job
  fails, on either of two errors: `MISSING`, the registry answers and does not
  serve the version; `UNCHECKED`, it could not be reached or read, so the
  version is neither verified nor known missing. Re-running the failed job
  checks again. A skipped registry is not asked. The job's timeout fits that
  bound for one extension (packages of one extension, such as its
  platform-specific `.vsix` files, are read once); a caller publishing more
  than one extension needs the timeout raised first.
- `VSCE_PAT` is a global Azure DevOps PAT (organization "All accessible
  organizations"), which Microsoft retires on 2026-12-01. After that the PAT
  stops working; remove the secret, and the caller uploads the Release's
  `.vsix` by hand with "Update" on its extension at
  [marketplace.visualstudio.com/manage](https://marketplace.visualstudio.com/manage).
- `OVSX_PAT` is an Open VSX access token, from the caller's
  [open-vsx.org](https://open-vsx.org) user settings. The namespace must
  already exist and match the extension's `publisher`
  (`npx ovsx create-namespace <publisher>` once, with the token). Open VSX
  needs only a free account (an Eclipse account and its publisher
  agreement), no card or paid account.
- Open VSX trusted publishing replaces `OVSX_PAT` with the run's GitHub
  OIDC ID token, so no secret is stored. Open VSX requires the first version
  to be published with a token. After that, register the caller's stub
  under Settings > Trusted Publishers on open-vsx.org, using the stub's
  owner, repository and filename (for example
  `create-github-release.yml`). Then grant `id-token: write` beside
  `contents: write` in the stub and stop passing `OVSX_PAT`. A token, when
  passed, still wins. Open VSX trusts any ref that runs the registered
  stub, and any step in that run: the grant reaches every step of the
  release run, the caller's `build_command` and whatever it installs
  included, not only the Open VSX publish step, so any of them can request
  the ID token Open VSX accepts.

```yaml
jobs:
  release:
    if: github.event.pull_request.merged == true
    permissions:
      contents: write
    uses: chrisgriffin/workflows/.github/workflows/_reusable-create-github-release.yml@develop
    with:
      build_command: npm ci && npm run package
      release_assets: ./*.vsix
      marketplace_packages: ./*.vsix
    secrets:
      VSCE_PAT: ${{ secrets.VSCE_PAT }}
      OVSX_PAT: ${{ secrets.OVSX_PAT }}
```

## `_reusable-sync-main-to-develop.yml` — the merge-back

After every push to `main`, merges `main` into `develop`; a conflict, or a
push the branch ruleset refuses, opens a PR instead of failing silently.

- Inputs: none.
- Secrets: `TARGET_TOKEN` or `RELEASE_PR_TOKEN` (falls back to `GITHUB_TOKEN`).
- The stub grants `contents: write` and `pull-requests: write`.

```yaml
jobs:
  sync:
    permissions:
      contents: write
      pull-requests: write
    uses: chrisgriffin/workflows/.github/workflows/_reusable-sync-main-to-develop.yml@develop
    secrets:
      RELEASE_PR_TOKEN: ${{ secrets.RELEASE_PR_TOKEN }}
```

## Composite actions

- `.github/actions/repo-standard` — the fleet's repo standard, run by
  `_reusable-node-ci.yml` in the caller's checkout: `check-claude-md.mjs`
  budgets `CLAUDE.md` (`claude-md-budget`) and fails one that restates a
  rule in `rules.json`, whose rows name each rule's one home in the
  operator's shared agent docs; `check-docs.mjs` holds `docs/` to the
  templates under `templates/` (`docs-owed`), and on a pull request fails one
  that adds or removes a directory without touching `docs/architecture.md`
  when the repo owes it. Those files are the one home of the rules, the
  templates and both checks: the runner downloads the action, so nothing is
  pasted into a body. `node .github/actions/repo-standard/sync-docs.mjs
<checkout> <doc>...` lays the templates a repo owes into its checkout,
  keeping its slot text.
- `.github/actions/pr-loop-gate` — checks the gate script out of
  chrisgriffin/ops at `develop` with `ops-token` and runs it with the PRs in
  `prs` as `GATE_PRS`; used by the Evaluator gate.
- `.github/actions/dispatch-sweep` — `gh workflow run stale-grade-sweep.yml`
  on the operator repo with `token`, scoped to the calling repo. No body here
  calls it: it serves the `v1` Release PR, merge-sweep and CI bodies until
  the last caller leaves `v1` (§ Versions). With no `token` it warns that the
  sweep was not started and exits 0 (#69).

## This repo's own workflows

The stubs every target carries, calling the bodies above at `develop` so this
repo is gated by what it ships: `evaluator-gate.yml`, `claude-mention.yml`
(`target: workflows`) and `build-check.yml`; no release flow (§ Versions).
`build-check.yml` is a plain
job named `build / ci` (the check every target's ruleset requires; a plain
job's check-run is its job name alone), that downloads an exact `actionlint` release, checks its sha256
against the published checksum, lints every workflow here with shellcheck,
runs `npm run format:check` and `npm run lint`, and runs `npm test`
(§ Tests); a plain job rather than a call of `_reusable-node-ci.yml`, since
that body is one of the files under test. `npm run verify` is the same chain
less actionlint. `package.json` carries the test suite's dev dependencies and
[chrisgriffin/config](https://github.com/chrisgriffin/config) at `#v1`:
Prettier reads its config (`"prettier": "@chrisgriffin/config/prettier"`)
and `eslint.config.mjs` spreads its ESLint base first. `specs/` holds the spec, plan and tasks behind
each change.

## Tests

`test/` holds a Jest suite, one file per body, that parses each workflow with
`js-yaml` and runs the shell that decides something the way the runner would
(`bash -e`, the step's own `env:` names) against throwaway git repos and
fixtures: the CI gate's scope, the repo standard's budget, docs check and
docs sync, the gate's PR resolution and push fan-out, the release PR's
version bump, PR list and changelog splice, the release's changelog cut and
Marketplace publish and read-back, the sync's refused-push fallback, the mention
hook's guard.
`test/workflows.test.js` pins what every file here follows: `workflow_call`
only, secrets declared by name, a timeout on every job, a full commit SHA on
every GitHub-owned action, nothing under `chrisgriffin/ops/.github`.

The suite moved here from the operator with the bodies (ops#1683, phase B),
so a change to a body is checked by the PR that makes it. The repo-standard
action's tests lay the real templates with its own sync and prove a filled
tree passes the docs check.
