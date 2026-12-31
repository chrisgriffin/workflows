/**
 * @jest-environment node
 *
 * `_reusable-node-ci.yml` — every target's CI gate. Its per-repo parts are
 * inputs (`claude_md_budget`, `docs_owed`, `rules_scan`, `docs_only_paths`,
 * `knip`). The
 * scope step (docs-only or the full gate, ops#976) is shell that decides
 * something, and runs here as the runner would run it, against trees built
 * in tmp; the CLAUDE.md budget and the docs/ standard are the repo-standard
 * action's, run in test/repo-standard.test.js.
 */
const { mkdirSync, readFileSync, writeFileSync } = require("fs")
const { spawnSync } = require("child_process")
const { dirname, join } = require("path")
const yaml = require("js-yaml")
const { tmp } = require("./tmp")
const { holds } = require("./workflow-file")

const WORKFLOW = join(
  __dirname,
  "..",
  ".github",
  "workflows",
  "_reusable-node-ci.yml",
)
const doc = yaml.load(readFileSync(WORKFLOW, "utf8"))
const steps = doc.jobs.ci.steps
const stepNamed = name => steps.find(s => s.name === name)

/** Run a step's own `run:` under `bash -e`, the shell Actions gives a bare run. */
function sh(step, cwd, env) {
  const r = spawnSync("bash", ["-e", "-c", step.run], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
  })
  return { code: r.status, out: `${r.stdout}${r.stderr}` }
}

describe("the inputs that replaced the per-repo tables", () => {
  const inputs = doc.on.workflow_call.inputs

  test.each([
    "claude_md_budget",
    "docs_owed",
    "rules_scan",
    "docs_only_paths",
    "bespoke_workflows",
    "only_paths",
    "asked_author",
  ])(
    "%s is an optional string input whose empty default skips its check",
    name => {
      expect(inputs[name]).toMatchObject({
        required: false,
        type: "string",
        default: "",
      })
    },
  )

  it("no step keys anything on github.repository: a repo's facts come from its stub", () => {
    for (const s of steps) expect(s.run || "").not.toMatch(/case "\$REPO"/)
  })

  it("NODE_AUTH_TOKEN is the one declared secret, and optional", () => {
    expect(Object.keys(doc.on.workflow_call.secrets)).toEqual([
      "NODE_AUTH_TOKEN",
    ])
    for (const s of Object.values(doc.on.workflow_call.secrets))
      expect(s.required).toBe(false)
  })
})

// A finished CI run reaches the loop App's webhook, which gates the PR, so
// this body sends no signal of its own anywhere.
describe("one job", () => {
  it("is ci alone, sending nothing to ops", () => {
    expect(Object.keys(doc.jobs)).toEqual(["ci"])
    expect(readFileSync(WORKFLOW, "utf8")).not.toMatch(
      /dispatch-sweep|chrisgriffin\/ops/,
    )
  })
})

// workflows#73 — Knip is the fleet's unused-code check: stock tool, pinned,
// opt-in per repo until that repo's findings are cleared.
describe("the Knip step (workflows#73)", () => {
  const knip = steps.find(s => /knip/.test(s.run || ""))

  it("is an optional boolean input that defaults to false", () => {
    expect(doc.on.workflow_call.inputs.knip).toMatchObject({
      required: false,
      type: "boolean",
      default: false,
    })
  })

  it("runs the stock tool pinned to one exact version, no wrapper", () => {
    expect(knip.run.trim()).toMatch(/^npx --yes knip@\d+\.\d+\.\d+$/)
  })

  it("runs only when the caller opted in and the change is not docs-only", () => {
    expect(knip.if).toBe(
      "inputs.knip && steps.scope.outputs.docs_only != 'true' && steps.scope.outputs.unrelated != 'true'",
    )
  })

  it("runs after install, so Knip sees node_modules", () => {
    expect(steps.indexOf(knip)).toBeGreaterThan(
      steps.indexOf(stepNamed("Install dependencies")),
    )
  })
})

// workflows#173 — the check for copied code runs once per pull request
// where the fleet's operator grades it, so this body has no input or step
// for it: every input is a per-repo part named here.
describe("no check for copied code here (workflows#173)", () => {
  it("takes only the per-repo inputs, and has no Copied code step", () => {
    expect(Object.keys(doc.on.workflow_call.inputs).sort()).toEqual([
      "asked_author",
      "bespoke_workflows",
      "claude_md_budget",
      "docs_only_paths",
      "docs_owed",
      "enforce_stubs",
      "install_command",
      "knip",
      "node_version",
      "only_paths",
      "rules_scan",
      "run",
      "skip_draft",
      "skip_main_push",
    ])
    expect(steps.find(s => s.name === "Copied code")).toBeUndefined()
  })
})

// ops#1434 — a ready release PR is verified on every event; a draft one is
// skipped whatever skip_draft says, inside the callee (the one sanctioned
// callee-only guard, build.md § Reusable workflows item 6).
describe("the ci job's guard", () => {
  const guard = doc.jobs.ci.if

  it("skips a draft release PR whatever skip_draft says", () => {
    expect(guard).toContain(
      "github.event.pull_request.head.ref != 'release/next'",
    )
    expect(guard).toContain("github.event.pull_request.draft == false")
  })

  it("no longer skips synchronize on a ready release PR", () => {
    expect(guard).not.toContain("github.event.action == 'synchronize'")
  })

  // #108: a push to main lands a tree the release PR's run already passed,
  // unless the caller says this job never ran on that PR.
  it("skips a push to main unless the caller passes skip_main_push: false", () => {
    expect(guard.replace(/\s+/g, " ")).toContain(
      "!(inputs.skip_main_push == true && github.event_name == 'push' && github.ref == 'refs/heads/main') &&",
    )
  })

  it("skip_main_push is an optional boolean input that defaults to true", () => {
    expect(doc.on.workflow_call.inputs.skip_main_push).toMatchObject({
      required: false,
      type: "boolean",
      default: true,
    })
  })

  it("keeps the draft skip it already had", () => {
    expect(guard).toContain("inputs.skip_draft != true")
  })
})

// A pull request that builds when asked: the job's own `if:`, read as the
// runner reads it, over each event a stub can send.
describe("a pull request that builds when asked (asked_author)", () => {
  const runs = (event = {}, inputs = {}, name = "pull_request") =>
    holds(
      doc.jobs.ci.if,
      {
        event_name: name,
        ref: name === "push" ? "refs/heads/develop" : "refs/pull/7/merge",
        event,
      },
      { skip_draft: true, skip_main_push: true, asked_author: "", ...inputs },
    )
  const pr = (login = "bot", base = "develop", draft = false) => ({
    draft,
    user: { login },
    base: { ref: base },
    head: { ref: "7-a-branch" },
  })
  const push = { action: "synchronize", pull_request: pr() }
  const label = (name, pull_request = pr()) => ({
    action: "labeled",
    label: { name },
    pull_request,
  })
  const ASKED = { asked_author: "bot" }

  it("skips each push by that author into develop, and runs on the build label", () => {
    for (const action of ["opened", "synchronize"])
      expect(runs({ ...push, action }, ASKED)).toBe(false)
    expect(runs(label("build"), ASKED)).toBe(true)
  })

  // A skip on an event that brings no commit lands over the last run's red.
  it("builds every event that brings no commit, so no skip sits over a red check", () => {
    for (const action of ["reopened", "ready_for_review", "edited"])
      expect(runs({ ...push, action }, ASKED)).toBe(true)
    expect(runs(label("expedite"), ASKED)).toBe(true)
  })

  it("still builds every push by anyone else, into main, or with the input unset", () => {
    expect(runs({ ...push, pull_request: pr("someone") }, ASKED)).toBe(true)
    expect(runs({ ...push, pull_request: pr("bot", "main") }, ASKED)).toBe(true)
    expect(runs(push)).toBe(true)
    expect(runs({}, ASKED, "push")).toBe(true)
  })

  it("runs no draft, even on the build label", () => {
    expect(runs(label("expedite", pr("someone")), ASKED)).toBe(true)
    expect(runs(label("build", pr("bot", "develop", true)), ASKED)).toBe(false)
  })
})

// ops#528 — a called workflow's `permissions:` block SETS the effective
// permissions within the caller's ceiling; it narrows, it does not merge. A
// CI body declaring only `contents: read` silently DISCARDS the
// `packages: read` a caller grants for a private package, and `npm ci` 403s.
// The caller end is pinned in each target's own suite.
describe("the ci job keeps the permissions its callers grant (ops#528)", () => {
  it("grants packages: read, or a private install cannot resolve", () => {
    expect(doc.jobs.ci.permissions).toMatchObject({
      contents: "read",
      packages: "read",
    })
  })

  it("its stated permissions stay a narrow allowlist, not write-all", () => {
    // The block exists because this job runs caller-supplied shell.
    const perms = doc.jobs.ci.permissions
    expect(typeof perms).toBe("object")
    for (const scope of Object.values(perms)) expect(scope).toBe("read")
  })
})

// ---------------------------------------------------------------------------
// ops#976 — the scope step: docs-only when every changed file matches one of
// the caller's `docs_only_paths` globs, decided against a real merge commit
// (the shape actions/checkout hands a pull_request run, first parent the
// base). Anything it cannot prove docs-only runs the gate.
// ---------------------------------------------------------------------------
describe("the scope step (ops#976)", () => {
  const scope = steps.find(s => s.id === "scope")

  function git(cwd, ...args) {
    const r = spawnSync("git", args, { cwd, encoding: "utf8" })
    if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`)
    return r.stdout
  }
  function write(cwd, file) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true })
    writeFileSync(join(cwd, file), `${file} ${Math.random()}\n`)
  }
  // A repo whose HEAD is a merge of a PR branch touching `files` into main,
  // or, with `merge: false`, a single commit (no HEAD^1: the diff must fail).
  function repo(files, { merge = true } = {}) {
    const cwd = tmp("node-ci-scope-")
    git(cwd, "init", "-q", "-b", "main")
    git(cwd, "config", "user.email", "t@example.com")
    git(cwd, "config", "user.name", "t")
    write(cwd, "README.md")
    write(cwd, "src/app.js")
    write(cwd, "docs/old.md")
    git(cwd, "add", "-A")
    git(cwd, "commit", "-qm", "base")
    if (!merge) return cwd
    git(cwd, "switch", "-qc", "pr")
    for (const f of files) {
      if (f.startsWith("-")) git(cwd, "rm", "-q", f.slice(1))
      else write(cwd, f)
    }
    git(cwd, "add", "-A")
    git(cwd, "commit", "-qm", "pr")
    git(cwd, "switch", "-q", "main")
    write(cwd, "src/other.js") // the base moved on: a true merge, not a fast-forward
    git(cwd, "add", "-A")
    git(cwd, "commit", "-qm", "base moves")
    git(cwd, "merge", "-q", "--no-ff", "--no-edit", "pr")
    return cwd
  }
  const SITE = "docs/** README.md .claude/** .github/CODEOWNERS"
  function outputs(cwd, env) {
    const out = join(cwd, ".gh-output")
    writeFileSync(out, "")
    const r = sh(scope, cwd, { ...env, GITHUB_OUTPUT: out })
    expect(r.code).toBe(0)
    return readFileSync(out, "utf8").trim().split("\n")
  }
  function decide(cwd, { event = "pull_request", paths = SITE } = {}) {
    return outputs(cwd, { EVENT: event, DOCS_ONLY_PATHS: paths }).find(l =>
      l.startsWith("docs_only="),
    )
  }
  const unrelated = (cwd, { event = "pull_request", only } = {}) =>
    outputs(cwd, { EVENT: event, ONLY_PATHS: only }).find(l =>
      l.startsWith("unrelated="),
    )

  // A PR that changes none of the caller's only_paths skips the gate, and
  // the job still reports its check (cgio's required `storybook` check).
  describe("only_paths", () => {
    const ONLY = "components/** .storybook/** package.json"
    test("a PR touching none of them is unrelated", () => {
      expect(
        unrelated(repo(["docs/new.md", "src/app.js"]), { only: ONLY }),
      ).toBe("unrelated=true")
    })
    test("one touched path runs the gate", () => {
      expect(
        unrelated(repo(["src/app.js", "components/deep/a.tsx"]), {
          only: ONLY,
        }),
      ).toBe("unrelated=false")
    })
    test("unset, or on a push, everything runs", () => {
      expect(unrelated(repo(["src/app.js"]), { only: "" })).toBe(
        "unrelated=false",
      )
      expect(
        unrelated(repo(["src/app.js"]), { only: ONLY, event: "push" }),
      ).toBe("unrelated=false")
    })
    test("a diff that cannot run proves nothing: the gate runs", () => {
      expect(unrelated(repo([], { merge: false }), { only: ONLY })).toBe(
        "unrelated=false",
      )
    })
    test("every step after the scope is skipped when unrelated", () => {
      const after = steps.slice(steps.indexOf(scope) + 1)
      expect(after.length).toBeGreaterThan(3)
      for (const s of after)
        expect(String(s.if)).toContain(
          "steps.scope.outputs.unrelated != 'true'",
        )
    })
  })

  test("every changed file matches → docs_only=true", () => {
    expect(
      decide(repo(["docs/new.md", "docs/deep/nested/x.png", "README.md"])),
    ).toBe("docs_only=true")
  })

  test("a deleted doc still counts as a doc", () => {
    expect(decide(repo(["-docs/old.md"]))).toBe("docs_only=true")
  })

  test("agent config and CODEOWNERS count only where the caller lists them", () => {
    const files = [".claude/settings.json", ".github/CODEOWNERS"]
    expect(decide(repo(files))).toBe("docs_only=true")
    // A repo whose tests read its CODEOWNERS leaves it off the list.
    expect(decide(repo(files), { paths: "docs/** .claude/**" })).toBe(
      "docs_only=false",
    )
  })

  test("one file outside the list → the full gate", () => {
    expect(decide(repo(["docs/new.md", "src/app.js"]))).toBe("docs_only=false")
  })

  test("each caller gets only its own list — README.md counts only when listed", () => {
    expect(decide(repo(["README.md"]), { paths: "docs/**" })).toBe(
      "docs_only=false",
    )
    expect(decide(repo(["docs/a.md"]), { paths: "docs/**" })).toBe(
      "docs_only=true",
    )
  })

  test("a push always runs the full gate", () => {
    expect(decide(repo(["docs/new.md"]), { event: "push" })).toBe(
      "docs_only=false",
    )
  })

  test("a caller passing no paths → the full gate", () => {
    expect(decide(repo(["docs/new.md"]), { paths: "" })).toBe("docs_only=false")
  })

  test("a diff that cannot be computed → the full gate", () => {
    expect(decide(repo([], { merge: false }))).toBe("docs_only=false")
  })

  describe("the wiring around it", () => {
    test("checkout fetches the merge commit's parents so HEAD^1 exists, and persists no credential", () => {
      const checkout = steps.find(s =>
        String(s.uses).startsWith("actions/checkout"),
      )
      expect(checkout.with["fetch-depth"]).toBe(2)
      expect(checkout.with["persist-credentials"]).toBe(false)
    })

    test("the step reads the event and the globs from env, not inline", () => {
      expect(scope.env.EVENT).toBe("${{ github.event_name }}")
      expect(scope.env.DOCS_ONLY_PATHS).toBe("${{ inputs.docs_only_paths }}")
      expect(scope.run).not.toContain("${{")
    })

    test("the repo's gate is skipped only on docs_only=true or an unrelated change", () => {
      const gate = steps.find(s => s.run === "${{ inputs.run }}")
      expect(gate.if).toBe(
        "steps.scope.outputs.docs_only != 'true' && steps.scope.outputs.unrelated != 'true'",
      )
    })
  })
})

// ops#1045, ops#1074 — the CLAUDE.md budget and the docs/ standard are the
// repo-standard composite action's files; test/repo-standard.test.js runs
// them. Pinned here: this body calls it with the caller's three inputs, and
// pastes none of its rules, templates or checks.
describe("the repo-standard step", () => {
  const step = steps.find(s => (s.uses || "").includes("repo-standard"))

  it("calls the action at develop with the caller's budget, owed docs and rules scan", () => {
    expect(step.uses).toBe(
      "chrisgriffin/workflows/.github/actions/repo-standard@develop",
    )
    expect(step.with).toEqual({
      "claude-md-budget": "${{ inputs.claude_md_budget }}",
      "docs-owed": "${{ inputs.docs_owed }}",
      "rules-scan": "${{ inputs.rules_scan }}",
      "bespoke-workflows": "${{ inputs.bespoke_workflows }}",
      "enforce-stubs": "${{ inputs.enforce_stubs }}",
    })
  })

  it("runs before install, whatever the scope decided", () => {
    expect(step.if).toBeUndefined()
    expect(steps.indexOf(step)).toBeLessThan(
      steps.indexOf(stepNamed("Install dependencies")),
    )
  })

  it("pastes no rule list, manifest or docs check into the body", () => {
    const text = readFileSync(WORKFLOW, "utf8")
    expect(text).not.toMatch(/const (RULES|MANIFEST)|node --input-type/)
  })
})
