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
writes `@develop` (decision 2 of the operator's accepted rebuild plan,
[#119](https://github.com/chrisgriffin/workflows/issues/119)). The bodies
already ran scripts out of the operator at `develop` and both composite
actions at `develop`, so a tag pinned nothing but the YAML around them. A PR
here is therefore a whole change: it is live the moment it merges.

`v1` stays where the last release left it (`v1.10.0`), and no caller names
it, so nothing here keeps a path for a `v1` body: no sweep dispatch.

### The stubs every caller carries

The PR loop's gate is no stub: the loop's GitHub App receives every repo's
events on its webhook and posts the required `Evaluator` status
([#187](https://github.com/chrisgriffin/workflows/issues/187)).

Every stub calls its body at `develop` and passes by name only the
secrets that body declares (each body's section below): a name it does not
declare fails the run at startup with zero jobs.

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
  not budgeted), `docs_owed` (empty: no templated doc owed), `rules_scan` (empty: no
  scan, and CLAUDE.md is held to the fleet's rules only when budgeted; paths
  name docs, none of which may restate a rule outside its home), `docs_only_paths`
  (empty: every PR runs the full chain), `only_paths` (empty: every PR runs;
  set, a PR changing none of those globs skips the chain and still reports
  its check), `bespoke_workflows` (empty: every workflow file must be a stub;
  below), `enforce_stubs` (`false`: the stub check only warns; `true` fails
  the gate on it), `knip` (`false`; `true` runs Knip, pinned
  to one version, so unused code fails the PR: set it in the PR that clears
  the repo's findings, with real entry points declared in its `knip.json`).
- Secrets: `NODE_AUTH_TOKEN` (optional, for a private registry; falls back to
  `GITHUB_TOKEN`). A finished run reaches the loop App's webhook, which gates
  the PR, so this body sends nothing anywhere.
- The `CLAUDE.md` budget, the `docs/` check and the stub check are the
  `repo-standard` action's (§ Composite actions). The check for copied code
  is not here: the fleet's operator runs it once per pull request when it
  grades it.
- **Every workflow file is a stub.** The fleet's features (CI, releases,
  publishing, deploy previews, Pages, snapshots) are bodies here, switched on
  by a stub and configured by inputs, so every job in the caller's
  `.github/workflows/` must be a `uses:` call on a `_reusable-*.yml` here, or
  run nothing but this repo's actions (`vscode-publish`, whose sign-in has to
  name the caller's own file). A feature a body lacks becomes an input on it,
  never a repo's own steps. A
  file whose work is unique to the repo goes in `bespoke_workflows`, and
  the operator's `fleet/registry.json` holds it with its reason. The check
  warns until the caller sets `enforce_stubs: true`, in the PR that clears
  its warnings: every caller is on `@develop`, so an enforcing default would
  turn each one's gate red the day it merged.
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

## `_reusable-claude-mention.yml` — the `@claude` responder

Posts a ⏳ placeholder and dispatches the reply to the operator for a real
`@claude` mention by the repo's owner, a member or a collaborator, and for any
comment or review the owner writes. An issue gets a reply only when it mentions
`@claude`, and never on an event of cgio-agent's; the operator's own webhook
starts a new issue's groom ([#202](https://github.com/chrisgriffin/workflows/issues/202)).
A comment or review cgio-agent writes is
answered only on a real `@claude` mention outside a blockquote, and never
when it carries an HTML comment marker (`<!--`), which every comment the
responder and the PR loop write does. Anyone else gets nothing. The dispatch
retries a GitHub server error (5xx) or a transport error with no HTTP status,
up to three tries; any other failure, a 4xx included, fails the run and names
the error.

- Inputs: `target` (required: the repo's overlay name in the operator).
- Secrets: `OPS_GH_TOKEN` (dispatches `mention.yml` on the operator; `TARGET_TOKEN` in the operator itself).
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
  with no `"version"` fails the step; it installs nothing). A caller with an
  `extra_build_command` runs on `ubuntu-latest`, any other on `ubuntu-slim`.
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
- The stub grants `contents: write` and `pull-requests: write`. The release PR's
  `Evaluator` status is the loop App's, like every other PR's.

```yaml
jobs:
  release-pr:
    permissions:
      contents: write
      pull-requests: write
    uses: chrisgriffin/workflows/.github/workflows/_reusable-release-pr.yml@develop
    secrets:
      RELEASE_PR_TOKEN: ${{ secrets.RELEASE_PR_TOKEN }}
```

## `_reusable-create-github-release.yml` — the GitHub Release

When a `release/*` or `hotfix/*` PR merges into `main`: reads the version from
`package.json`, cuts that version's changelog section, creates the Release and
tag, and optionally attaches assets or publishes an npm package. A VS Code
extension is published by the caller's next job (§ `vscode-publish`), which
reads this one's `version` output.

- Inputs: `node_version` (`22`), `build_command`, `release_assets`,
  `npm_registry_url`, `npm_scope` (`@chrisgriffin`), `npm_provenance`
  (`false`; `true` publishes with `--provenance --access public`, and the stub
  grants `id-token: write`), `marketplace_packages`
  (all but the first two defaults empty: the bare path), `floating_major_tag`
  (`false`; `true` also moves the `vX` tag onto the release, for a repo
  other repos `uses:` by tag).
- Secrets: `NPM_TOKEN` (only with `npm_registry_url`: on the public npm
  registry it is the fallback for trusted publishing, below; GitHub Packages
  does not need it), `VSCE_PAT` and `OVSX_PAT`
  (only with `marketplace_packages`). All optional,
  passed by name.
- Output: `version`, the version released.
- `marketplace_packages` publishes an extension from a job of this body's own.
  It is for a caller not yet moved to § `vscode-publish`: Marketplace trusted
  publishing never works here, so only `VSCE_PAT` can publish.
- The stub grants `contents: write` (`packages: write` to publish to GitHub
  Packages, `id-token: write` for trusted publishing).
- The npm publish runs in the release job, right after the Release is
  created, against `npm_registry_url`. On GitHub Packages it authenticates
  with the automatic `GITHUB_TOKEN`, or with `NPM_TOKEN` when the caller
  passed one. The public npm registry (`https://registry.npmjs.org`) does not
  accept `GITHUB_TOKEN`: a caller publishing there uses trusted publishing,
  `NPM_TOKEN` from its own repository secret, or both.
- npm trusted publishing signs in with the run's GitHub OIDC ID token, so no
  secret is stored. To turn it on, grant `id-token: write` beside
  `contents: write` in the stub. Then, on
  [npmjs.com](https://www.npmjs.com), open the package's Settings > Trusted
  publishing, choose GitHub Actions, and enter:

  | Field                | Value                                                                       |
  | -------------------- | --------------------------------------------------------------------------- |
  | Organization or user | the caller's repository owner                                               |
  | Repository           | the caller's repository name                                                |
  | Workflow filename    | the caller's stub, such as `create-github-release.yml`, not the body's file |
  | Environment name     | empty                                                                       |
  | Allowed actions      | turn on `npm publish`, which a new setting leaves off                       |

  npm does not check these values when they are saved: a wrong one shows up
  as a failed publish. A new setting expires unless a publish uses it within
  2 days, so create it just before a release. `package.json`'s
  `repository.url` must name the caller's repository. All of this is in npm's
  [guide](https://docs.npmjs.com/trusted-publishers).

- With that grant, trusted publishing goes first and `NPM_TOKEN` is the
  fallback. When trusted publishing fails and the stub passes `NPM_TOKEN`,
  the job publishes with it, stays green, and leaves a warning on the run with
  the reason. With no `NPM_TOKEN`, the job fails with that reason. A run
  that used trusted publishing carries a notice saying so. Without the grant,
  `NPM_TOKEN` is the only way to publish.
- npm plans to
  [stop accepting direct publishes](https://blog.github.com/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/)
  with a stored token on February 28, 2027, and to expire those tokens then.
  A write token lasts 90 days at most in any case. After that date only
  trusted publishing works here; remove the secret once a run carries that
  notice.
- A package's first publish cannot use trusted publishing: the setting is on
  the package's own page, so
  [the package must exist](https://docs.npmjs.com/cli/v11/commands/npm-trust).
  While npm accepts stored tokens, the first release publishes with an
  `NPM_TOKEN` allowed to create packages, and leaves the warning. After that,
  a maintainer publishes the first version from their own machine, signed in
  with two-factor authentication: check out the head of `release/next`, run
  `npm publish`, and only then merge it, so the release finds the version
  already published and skips it. Add the trusted publisher next, for the
  second release.
- npm signs a trusted publish from a public repository with provenance by
  itself. `npm_provenance` asks for it on the fallback too.
- The `id-token: write` grant reaches every step of the release run, the
  caller's `build_command` and whatever it installs included, not only the
  publish step, so any of them can request the ID token npm accepts, and Open
  VSX's when the stub is registered there. A stub that publishes only an
  extension grants it to its publish job alone (§ `vscode-publish`).
- A version the registry already has is skipped, green. The retry, for a
  publish that failed after its Release was cut: run from `main`, the
  `republish` job publishes `main`'s version again, without cutting a
  Release. It needs two changes to the stub: `workflow_dispatch` in its
  `on:`, and the job's guard widened to let a dispatch through, or the call
  is skipped and the run is green with nothing published. The release job
  inside the body still runs only for a merged `release/` or `hotfix/` PR.

```yaml
on:
  pull_request:
    types: [closed]
    branches: [main]
  workflow_dispatch:
jobs:
  release:
    if: >-
      github.event_name == 'workflow_dispatch' ||
      github.event.pull_request.merged == true
```

## `vscode-publish` — a VS Code extension to the Marketplace and Open VSX

A composite action, `.github/actions/vscode-publish`: downloads a Release's
`.vsix` files and publishes them to each registry it can publish to. It runs
in a job of the caller's own release stub, after the release. For an extension
already on Open VSX, with both trusted publishing setups below done:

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
  publish:
    needs: release
    if: needs.release.outputs.version != ''
    runs-on: ubuntu-latest
    timeout-minutes: 30
    permissions:
      contents: read
      id-token: write
    steps:
      - name: Publish to the VS Code Marketplace and Open VSX
        uses: chrisgriffin/workflows/.github/actions/vscode-publish@develop
        with:
          version: ${{ needs.release.outputs.version }}
          packages: ./*.vsix
          vsce-pat: ${{ secrets.VSCE_PAT }}
```

- **It is an action because the Marketplace matches its policy against the
  file the publishing job belongs to.** A job inside a reusable workflow
  belongs to that workflow, so a policy naming the caller's stub is refused:
  `401 The token could not be exchanged for the specified publisher`.
  Microsoft's
  [guide](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)
  does not say so. It was measured in
  [one run against one policy](https://github.com/chrisgriffin/token-atlas/actions/runs/52075496948):
  200 from a job in the stub, 401 from a reusable workflow. Open VSX matches
  the file that started the run, so it accepts either.
- Inputs: `version` and `packages` (a glob matched against the Release's
  assets), both required; `vsce-pat` and `ovsx-pat`, both optional, passed
  from the caller's secrets by name. A first release to Open VSX adds
  `ovsx-pat: ${{ secrets.OVSX_PAT }}`, or the job fails there: Open VSX takes
  no trusted publish for an extension it does not have.
- The `if:` is the guard: a merge that is not a release skips the body's
  release job, but the call still concludes success, so `needs: release` alone
  would run the publish job with no version. A release always outputs its
  version, so the `if:` skips only a merge that cut none; an empty `version`
  handed to the action fails the job, so a release never goes green
  unpublished.
- The job's `timeout-minutes` must be 30, which an action cannot set itself;
  the stub check fails a job without one.
- The release job above grants no `id-token: write`, so the build and what it
  installs cannot request the sign-in; only the publish job can.
- The Marketplace is published to with trusted publishing or `VSCE_PAT`, and
  Open VSX with `OVSX_PAT` or trusted publishing, by
  `vsce publish --skip-duplicate` and `ovsx publish --skip-duplicate`. A
  registry with no way to publish is skipped with a notice; the two are
  independent, and the job fails if either publish failed. A failed publish is retried by re-running the run; the job reads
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
- Marketplace trusted publishing signs in with the run's GitHub OIDC ID
  token, so no secret is stored. To turn it on, open the publisher at
  [marketplace.visualstudio.com/manage](https://marketplace.visualstudio.com/manage),
  and under Trusted Publishing create a policy with the caller's repository
  owner, repository and stub filename (for example
  `create-github-release.yml`), and no environment. Then grant
  `id-token: write` in the publish job. For a private repository, Microsoft
  says to run the stub within 48 hours of creating the policy, so create it
  just before a release. The policy names no branch, so a run of that file on
  any branch of the repository can sign in.
- With that grant, trusted publishing goes first and `VSCE_PAT` is the
  fallback. When trusted publishing fails and the stub passes `VSCE_PAT`, the
  job publishes with it, stays green, and leaves a warning on the run with the
  reason. With no `VSCE_PAT`, the job fails with that reason, so a job that
  grants it for Open VSX needs a Marketplace policy too. Without the grant,
  `VSCE_PAT` is the only way to publish.
- `VSCE_PAT` is a global Azure DevOps PAT (organization "All accessible
  organizations"), which Microsoft retires on 2027-01-27. After that only
  trusted publishing works; remove the secret. Until a caller has it, someone
  uploads the Release's `.vsix` by hand with "Update" on its extension at the
  same page.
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
  `create-github-release.yml`). Then grant `id-token: write` in the publish
  job and stop passing `OVSX_PAT`. A token, when
  passed, still wins on Open VSX, the reverse of the Marketplace. Open VSX
  trusts any ref that runs the registered stub.

## `_reusable-deploy-pages.yml` — GitHub Pages

Builds a static site with the caller's command and publishes its folder to
the repo's GitHub Pages.

- Inputs: `build_command` (required), `path` (`storybook-static`),
  `node_version` (`22`).
- Secrets: none.
- The stub grants `contents: read`, `pages: write` and `id-token: write`, and
  holds the `pages` concurrency group. Pages' source is "GitHub Actions".

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:
concurrency:
  group: pages
  cancel-in-progress: false
jobs:
  pages:
    permissions:
      contents: read
      pages: write
      id-token: write
    uses: chrisgriffin/workflows/.github/workflows/_reusable-deploy-pages.yml@develop
    with:
      build_command: npm run build:tokens && npm run build-storybook
```

## `_reusable-metrics-snapshot.yml` — the GA4 snapshot

On the caller's schedule, runs its GA4 report command and commits the JSON,
`latest.json` and a dated copy, to a payload-only branch, which the
operator reads through the repo's `metrics_snapshot` registry row.

- Inputs: `command` (`npm run ga4:report --silent -- --json`; `--days <n>` is
  appended), `days` (`14`), `branch` and `dir` (`feedback-reports`),
  `node_version` (`22`).
- Secrets: `GA4_PROPERTY_ID`, `GA4_CREDENTIALS_JSON` (both required).
- The stub grants `contents: write`, and `packages: read` when its install
  pulls a private package.

## `_reusable-deploy-preview.yml` — the Netlify deploy preview

Every fleet site's PR preview, one body (workflows#159): asks the site's build
hook to build the PR's branch (the release PR's as `release-preview`), links
`<branch>--<site>.netlify.app` as the `Deploy preview` status, waits until it
serves the PR's head (`X-Commit-Ref`), and writes it into the description.
Netlify's own PR builds stay off on every site.

- Inputs: `site`, the Netlify site's name.
- Secrets: `NETLIFY_PREVIEW_HOOK` (set on each repo by ops's `netlify:sync`),
  and `RELEASE_PR_TOKEN`, optional: without it the release PR gets no preview,
  only a notice.
- The site must serve the commit Netlify built (its build's `COMMIT_REF`) as
  an `X-Commit-Ref` response header, as chrisgriffin.io's `next.config.ts`
  does, or every wait times out red; and Netlify's own Deploy Previews must be
  off.
- The stub runs on `pull_request` (opened, synchronize, reopened,
  ready_for_review) and grants `statuses: write` and `pull-requests: write`.

```yaml
on:
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review]
permissions: {}
jobs:
  preview:
    permissions:
      statuses: write
      pull-requests: write
    uses: chrisgriffin/workflows/.github/workflows/_reusable-deploy-preview.yml@develop
    with:
      site: <site>
    secrets:
      NETLIFY_PREVIEW_HOOK: ${{ secrets.NETLIFY_PREVIEW_HOOK }}
      RELEASE_PR_TOKEN: ${{ secrets.RELEASE_PR_TOKEN }}
```

## `_reusable-sync-main-to-develop.yml` — the merge-back

After every push to `main`, puts `main` on `develop`, with no PR when every
file that changes is `main`'s own. A conflict, a file that mixes both sides,
or a push the branch ruleset keeps refusing opens a PR instead. A refused push
is tried again from the newest `develop` for about 25 seconds, which leaves a
GitHub App that may push there the time to do it.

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
  when the repo owes it; `check-workflows.mjs` fails a workflow file with a
  job that is neither a `uses:` call on a body here nor made only of this
  repo's actions, unless the caller lists it in
  `bespoke-workflows`. Those files are the one home of the rules, the
  templates and both checks: the runner downloads the action, so nothing is
  pasted into a body. `node .github/actions/repo-standard/sync-docs.mjs
<checkout> <doc>...` lays the templates a repo owes into its checkout,
  keeping its slot text.
- `.github/actions/npm-publish` — the fleet's one `npm publish`, skipping a
  version the registry already has, by trusted publishing first on the public
  npm registry; the release body's publish and its `republish` retry both call
  it.
- `.github/actions/vscode-publish` — publishes a Release's `.vsix` to the VS
  Code Marketplace and Open VSX (§ `vscode-publish`).
- `.github/actions/setup-npm` — installs the fleet's npm into its own prefix
  under `$RUNNER_TEMP` and puts it first on `PATH`, ahead of the one
  setup-node brings, which it never installs over (workflows#157), and does
  nothing when the job already ran it; the one place its version
  (`NPM_VERSION`) is written.
  Node 22 bundles npm 10, whose `npm ci` refuses a lockfile npm 11 wrote;
  every workflow job here that installs the caller's dependencies runs it
  after setup-node and before that install, under the install's own `if:`, and
  `vscode-publish` runs it before its `npx` (workflows#151). `npm-publish` runs
  it for trusted publishing, which npm 10 does not have. A job step that needs
  neither (`release-pr`'s tool install and `npm version`, a publish with a
  stored token alone) uses the npm setup-node brought.

## This repo's own workflows

The stubs every target carries, calling the bodies above at `develop` so this
repo is gated by what it ships: `claude-mention.yml` (`target: workflows`) and `build-check.yml`; no release flow (§ Versions).
`build-check.yml` is a plain
job named `build / ci` (the check every target's ruleset requires; a plain
job's check-run is its job name alone), that downloads an exact `actionlint` release, checks its sha256
against the published checksum, lints every workflow here with shellcheck, and
runs shellcheck over every action's `run:` blocks, which actionlint does not read,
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
docs sync, the release PR's
version bump, PR list and changelog splice, the release's changelog cut and
Marketplace publish, token fallback and read-back, the npm publish and its
token fallback, the sync's refused-push fallback, the mention
hook's guard.
`test/tmp.js` is the tmp-directory helper the CI gate suite imports.
`test/workflows.test.js` pins what every file here follows: `workflow_call`
only, secrets declared by name, a timeout on every job, a full commit SHA on
every GitHub-owned action, nothing under `chrisgriffin/ops/.github`.

The suite moved here from the operator with the bodies (ops#1683, phase B),
so a change to a body is checked by the PR that makes it. The repo-standard
action's tests lay the real templates with its own sync and prove a filled
tree passes the docs check.
