/**
 * @jest-environment node
 *
 * `_reusable-sync-main-to-develop.yml` — after every push to main, main is
 * owed to develop. The merge step's shell RUNS here against real git repos
 * in tmp (the spawn-real-git convention): asserting on the YAML's text would
 * only prove the words changed, not which merge is pushed.
 */
const { execFileSync } = require("child_process")
const { mkdtempSync, writeFileSync, readFileSync, rmSync } = require("fs")
const { tmpdir } = require("os")
const { join } = require("path")
const yaml = require("js-yaml")

const WORKFLOW = join(
  __dirname,
  "..",
  ".github",
  "workflows",
  "_reusable-sync-main-to-develop.yml",
)
const text = readFileSync(WORKFLOW, "utf8")
const doc = yaml.load(text)
const steps = doc.jobs.sync.steps

const dirs = []
const tmp = p => {
  const d = mkdtempSync(join(tmpdir(), p))
  dirs.push(d)
  return d
}
afterAll(() => dirs.forEach(d => rmSync(d, { recursive: true, force: true })))

const git = (cwd, ...a) =>
  execFileSync("git", a, { cwd, encoding: "utf8" }).trim()

// TARGET_TOKEN || RELEASE_PR_TOKEN || GITHUB_TOKEN, not bare TARGET_TOKEN:
// one caller has TARGET_TOKEN, every other has RELEASE_PR_TOKEN (ops#436),
// and both are PATs that a ruleset's bypass list can name. What must never
// come back is GITHUB_TOKEN as the ONLY credential on a push (ops#429).
const FALLBACK =
  "${{ secrets.TARGET_TOKEN || secrets.RELEASE_PR_TOKEN || secrets.GITHUB_TOKEN }}"

describe("the token that pushes", () => {
  it("is declared by name: TARGET_TOKEN and RELEASE_PR_TOKEN, both optional", () => {
    expect(Object.keys(doc.on.workflow_call.secrets).sort()).toEqual([
      "RELEASE_PR_TOKEN",
      "TARGET_TOKEN",
    ])
  })

  it("the checkout, the fetch and the merge step all prefer the PAT chain", () => {
    const checkout = steps.find(s =>
      String(s.uses).startsWith("actions/checkout"),
    )
    expect(checkout.with.token).toBe(FALLBACK)
    expect(steps.find(s => s.id === "check").env.TOKEN).toBe(FALLBACK)
    expect(mergeStep().env.GH_TOKEN).toBe(FALLBACK)
  })

  // ops#1685: no credential persisted into .git/config; that each fetch and
  // push then carries its own is pinned for every body in workflows.test.js.
  it("is never persisted into .git/config", () => {
    const checkout = steps.find(s =>
      String(s.uses).startsWith("actions/checkout"),
    )
    expect(checkout.with["persist-credentials"]).toBe(false)
  })
})

describe("the conflict PR", () => {
  it("requests the owner as reviewer in a separate, soft-failing step", () => {
    // Inline on `gh pr create` it used to fail the whole create when the
    // PAT's actor was the reviewer (GitHub rejects a request from a PR's own
    // author), silently leaving the branch pushed with no PR at all.
    expect(mergeStep().run).toMatch(
      /gh pr edit "\$BRANCH" --add-reviewer "\$GITHUB_REPOSITORY_OWNER" 2>\/dev\/null \|\| true/,
    )
  })
})

/** The step that merges and opens the PR a person must see. */
function mergeStep() {
  const step = steps.find(s => s.name === "Merge main into develop")
  if (!step) throw new Error("step 'Merge main into develop' not found")
  return step
}

/** An origin whose `main` is a release ahead, and a clone of it. */
function makeRepos({
  developAdds = false,
  developEditsOtherHunk = false,
  developEditsSameLine = false,
} = {}) {
  const origin = tmp("sync-origin-")
  git(origin, "init", "-q", "--bare", "-b", "develop")

  const work = tmp("sync-work-")
  git(work, "init", "-q", "-b", "develop")
  git(work, "config", "user.email", "t@t")
  git(work, "config", "user.name", "t")
  const pkg = (version, name) =>
    `{\n  "version": "${version}",\n  "a": 1,\n  "b": 2,\n  "c": 3,\n  "name": "${name}"\n}\n`
  writeFileSync(join(work, "package.json"), pkg("0.11.0", "x"))
  git(work, "add", "-A")
  git(work, "commit", "-qm", "base")
  git(work, "push", "-q", origin, "develop")

  // main moves ahead, as after a release.
  git(work, "checkout", "-q", "-b", "main")
  writeFileSync(join(work, "package.json"), pkg("0.12.0", "x"))
  git(work, "add", "-A")
  git(work, "commit", "-qm", "chore: release v0.12.0")
  git(work, "push", "-q", origin, "main")
  git(work, "checkout", "-q", "develop")

  if (developAdds) {
    writeFileSync(join(work, "late.txt"), "late\n")
    git(work, "add", "-A")
    git(work, "commit", "-qm", "feat: late")
    git(work, "push", "-q", origin, "develop")
  }

  // develop edits another hunk of the same file after the release was cut:
  // the merge is clean, and the merged file is neither side's.
  if (developEditsOtherHunk) {
    writeFileSync(join(work, "package.json"), pkg("0.11.0", "y"))
    git(work, "commit", "-qam", "feat: rename")
    git(work, "push", "-q", origin, "develop")
  }

  if (developEditsSameLine) {
    writeFileSync(join(work, "package.json"), pkg("0.11.5", "x"))
    git(work, "commit", "-qam", "fix: bump")
    git(work, "push", "-q", origin, "develop")
  }

  git(work, "remote", "add", "origin", origin)
  git(work, "fetch", "-q", "origin")
  return { origin, work }
}

/** A `gh` on PATH that records argv instead of calling GitHub, where a PR of
 *  each head in `open` is open. */
function ghShim(open = "") {
  const dir = tmp("sync-gh-")
  const log = join(dir, "gh.log")
  writeFileSync(
    join(dir, "gh"),
    [
      "#!/bin/sh",
      `case "$*" in "pr list"*) echo "${open}"; exit 0 ;; esac`,
      `printf '%s\\n' "$*" >> "${log}"`,
      "exit 0",
    ].join("\n"),
    { mode: 0o755 },
  )
  return { dir, log }
}

function runStep({ work, shim }) {
  try {
    const stdout = execFileSync("bash", ["-e", "-c", mergeStep().run], {
      cwd: work,
      encoding: "utf8",
      stdio: "pipe",
      env: {
        ...process.env,
        PATH: `${shim.dir}:${process.env.PATH}`,
        GH_TOKEN: "t",
        GITHUB_REPOSITORY_OWNER: "acme",
      },
    })
    return { status: 0, stdout, stderr: "" }
  } catch (err) {
    return {
      status: err.status ?? 1,
      stdout: err.stdout ?? "",
      stderr: err.stderr ?? "",
    }
  }
}

const ghCalls = log => {
  try {
    return readFileSync(log, "utf8")
  } catch {
    return ""
  }
}

const branches = origin =>
  git(origin, "for-each-ref", "--format=%(refname:strip=2)", "refs/heads")

/** The step run on `makeRepos(o)`: its exit, output, gh calls and origin. */
function sync({ open, refuses, moves, ...o }) {
  const { origin, work } = makeRepos(o)
  // Another PR merges into develop between the job's fetch and its push.
  if (moves) {
    const tree = git(origin, "rev-parse", "develop^{tree}")
    const next = git(
      work,
      "commit-tree",
      tree,
      "-p",
      "develop",
      "-m",
      "feat: new",
    )
    git(work, "push", "-q", origin, `${next}:refs/heads/next`)
    writeFileSync(
      join(origin, "hooks", "pre-receive"),
      "#!/bin/sh\n[ -e moved ] && exit 0\n: > moved\nunset GIT_QUARANTINE_PATH\ngit update-ref refs/heads/develop refs/heads/next\nexit 1\n",
      { mode: 0o755 },
    )
  }
  // As a ruleset that requires a PR does.
  if (refuses)
    writeFileSync(
      join(origin, "hooks", "update"),
      '#!/bin/sh\n[ "$1" != refs/heads/develop ]\n',
      { mode: 0o755 },
    )
  const was = git(origin, "rev-parse", "develop")
  const shim = ghShim(open)
  const r = runStep({ work, shim })
  const branch = branches(origin)
    .split("\n")
    .find(b => b.startsWith("sync/main-to-develop-"))
  return {
    ...r,
    calls: ghCalls(shim.log),
    branch,
    pkg: branch && git(origin, "show", `${branch}:package.json`),
    log: git(origin, "log", "--format=%s", "develop"),
    developMoved: git(origin, "rev-parse", "develop") !== was,
    developHasMain:
      git(origin, "merge-base", "develop", "main") ===
      git(origin, "rev-parse", "main"),
  }
}

// A copy of agentic-ds has no App: with no push and no PR, its main never went
// back to develop.
describe("a clean merge of main's own files", () => {
  const CLEAN = [
    ["develop has nothing of its own", {}],
    ["develop has work of its own", { developAdds: true }],
  ]

  it.each(CLEAN)("is pushed, with no PR: %s", (_, o) => {
    const r = sync(o)
    expect(r.status).toBe(0)
    expect(r.calls).toBe("")
    expect(r.branch).toBeUndefined()
    expect(r.developHasMain).toBe(true)
  })

  it.each(CLEAN)("opens a PR when develop refuses the push: %s", (_, o) => {
    const r = sync({ ...o, refuses: true })
    expect(r.status).toBe(0)
    expect(r.developMoved).toBe(false)
    expect(r.pkg).toContain("0.12.0")
    expect(r.calls).toMatch(/--body `main` goes back into `develop`\./)
    expect(r.calls).toContain("because `develop` refused the push")
  })

  it("is merged again when develop moved under the push", () => {
    const r = sync({ moves: true })
    expect(r.status).toBe(0)
    expect(r.calls).toBe("")
    expect(r.developHasMain).toBe(true)
    expect(r.log).toContain("feat: new")
  })

  it("is skipped in this account's repos, where an App does it", () => {
    expect(doc.jobs.sync.if).toBe("github.repository_owner != 'chrisgriffin'")
  })

  it("a develop that holds main already says so", () => {
    const { origin, work } = makeRepos()
    git(origin, "update-ref", "refs/heads/develop", "refs/heads/main")
    const shim = ghShim()
    const r = runStep({ work, shim })
    expect(r.status).toBe(0)
    expect(r.stdout).toContain("develop already holds main.")
    expect(ghCalls(shim.log)).toBe("")
  })
})

describe("a merge that needs a person opens a PR", () => {
  it("a conflict: the files in the first line, the markers in the branch", () => {
    const r = sync({ developEditsSameLine: true })
    expect(r.status).toBe(0)
    expect(r.pkg).toMatch(/^<{7} /m)
    expect(r.calls).toMatch(
      /--body `main` and `develop` conflict in `package\.json`\./,
    )
    expect(r.calls).toMatch(/conflict markers still in it/)
    expect(r.calls).toContain("--base develop")
    expect(r.calls).toContain("--add-reviewer acme")
    expect(r.developMoved).toBe(false)
  })

  // An open sync PR holds an older main: a later release's merge-back that
  // needs a person opens its own, conflict or mixed.
  it.each([
    ["a conflict", { developEditsSameLine: true }],
    ["a mixed file", { developEditsOtherHunk: true }],
  ])("%s opens its own PR while an older sync PR is open", (_, o) => {
    const r = sync({ ...o, open: "sync/main-to-develop-1234567" })
    expect(r.status).toBe(0)
    expect(r.calls).toContain("pr create")
    expect(r.branch).toMatch(/^sync\/main-to-develop-/)
    expect(r.pkg).toContain("0.12.0")
  })

  // workflows#149: when develop and main edited different hunks of one file,
  // the merged file is neither side's, and a person must see it.
  it("a clean merge that mixes both sides of a file, which it names", () => {
    const r = sync({ developEditsOtherHunk: true })
    expect(r.status).toBe(0)
    expect(r.pkg).toContain("0.12.0")
    expect(r.pkg).toContain('"y"')
    expect(r.calls).toMatch(
      /--body `main` and `develop` both changed `package\.json`\./,
    )
    expect(r.calls).not.toMatch(/conflict markers still in it/i)
    expect(r.calls).toContain("--add-reviewer acme")
    expect(r.developMoved).toBe(false)
  })
})
