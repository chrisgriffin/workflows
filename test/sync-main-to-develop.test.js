/**
 * @jest-environment node
 *
 * `_reusable-sync-main-to-develop.yml` — after every push to main, merge main
 * back into develop. The merge step's shell RUNS here against real git repos
 * in tmp (the spawn-real-git convention): asserting on the YAML's text would
 * only prove the words changed, not that a refused push still produces a PR.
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
      /gh pr edit "\$BRANCH" --add-reviewer chrisgriffin 2>\/dev\/null \|\| true/,
    )
    // ops#3246: only the conflict PR asks for him.
    expect(mergeStep().run).toMatch(/markers still in it.*" review$/m)
  })
})

/** The `run:` body of the step that merges and pushes. */
function mergeStep() {
  const step = steps.find(s => s.name === "Merge main into develop")
  if (!step) throw new Error("step 'Merge main into develop' not found")
  return step
}

/**
 * A bare origin whose `develop` refuses every push — a ruleset with no bypass
 * actor, reproduced. Other refs (the sync/* branch) are accepted, exactly as
 * on a real repo where only `develop` and `main` are covered.
 */
function makeRepos({
  refuseDevelop,
  developEditsOtherHunk = false,
  developEditsSameLine = false,
}) {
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

  if (refuseDevelop) {
    const hook = join(origin, "hooks", "pre-receive")
    writeFileSync(
      hook,
      [
        "#!/bin/sh",
        "while read _old _new ref; do",
        '  case "$ref" in',
        "    refs/heads/develop)",
        '      echo "remote: error: GH013: Repository rule violations found for refs/heads/develop." >&2',
        "      exit 1 ;;",
        "  esac",
        "done",
        "exit 0",
      ].join("\n"),
      { mode: 0o755 },
    )
  }

  git(work, "remote", "add", "origin", origin)
  git(work, "fetch", "-q", "origin")
  return { origin, work }
}

/**
 * A `gh` on PATH that records argv instead of calling GitHub, and a `sleep`
 * that waits for nothing: it runs `between`, what another pusher does to the
 * origin between two rounds, and logs itself.
 */
function ghShim(between = "") {
  const dir = tmp("sync-gh-")
  const log = join(dir, "gh.log")
  writeFileSync(
    join(dir, "gh"),
    ["#!/bin/sh", `printf '%s\\n' "$*" >> "${log}"`, "exit 0"].join("\n"),
    { mode: 0o755 },
  )
  const naps = join(dir, "naps.log")
  writeFileSync(
    join(dir, "sleep"),
    ["#!/bin/sh", `echo nap >> "${naps}"`, between, "exit 0"].join("\n"),
    { mode: 0o755 },
  )
  return { dir, log, naps }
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

// ops#523 — a push to develop being REFUSED, not just a merge conflicting. A
// ruleset only exempts actors it explicitly names; admin status is not a
// bypass. The clean merge succeeded, the push was rejected, the step died
// under `bash -e`, and `develop` silently stayed a release behind `main`
// until the next release PR proposed a version BELOW the published one.
describe("a refused push to develop opens a PR instead of failing (ops#523)", () => {
  // One clean merge whose every push is refused, read by the tests below: what
  // it asked gh, what it printed, how often it waited and what it left.
  let refused
  beforeAll(() => {
    const { origin, work } = makeRepos({ refuseDevelop: true })
    const shim = ghShim()
    const r = runStep({ work, shim })
    const [calls, naps] = [ghCalls(shim.log), ghCalls(shim.naps)]
    refused = {
      origin,
      status: r.status,
      out: r.stdout + r.stderr,
      calls,
      naps,
    }
  })

  it("pushes directly when the ruleset allows it", () => {
    const { origin, work } = makeRepos({ refuseDevelop: false })
    const shim = ghShim()
    const r = runStep({ work, shim })

    expect(r.status).toBe(0)
    // develop on the origin actually advanced.
    expect(git(origin, "show", "develop:package.json")).toContain("0.12.0")
    // No PR needed.
    expect(ghCalls(shim.log)).not.toContain("pr create")
  })

  it("opens a PR — and does NOT fail the job — when develop refuses the push", () => {
    const { origin, status, calls } = refused
    // The whole point: the step must not die under `bash -e`.
    expect(status).toBe(0)

    // A sync branch reached the origin, carrying the merge.
    const branches = git(
      origin,
      "for-each-ref",
      "--format=%(refname:strip=2)",
      "refs/heads",
    ).split("\n")
    const sync = branches.find(b => b.startsWith("sync/main-to-develop-"))
    expect(sync).toBeDefined()
    expect(git(origin, "show", `${sync}:package.json`)).toContain("0.12.0")

    // And a PR was opened against develop.
    expect(calls).toContain("pr create")
    expect(calls).toContain("--base develop")

    // develop itself is untouched — the refusal held.
    expect(git(origin, "show", "develop:package.json")).toContain("0.11.0")
  })

  it("the PR says the merge is clean, so a reviewer does not hunt for conflict markers", () => {
    const { calls } = refused
    expect(calls).toMatch(/clean/i)
    // The conflict PR's wording must NOT be reused here — it tells the
    // reviewer to resolve markers that do not exist.
    expect(calls).not.toMatch(/conflict markers still in it/i)
  })

  it("notes the refusal in the log, so the cause is visible in the run", () => {
    expect(refused.out).toContain("::notice::")
    expect(refused.out).toMatch(/refused/i)
    expect(refused.out).not.toMatch(/bypass actor/i)
  })

  // workflows#148: its files are main's, already merged.
  it("requests no reviewer, and the body says there is nothing to review", () => {
    const { calls } = refused
    expect(calls).not.toContain("--add-reviewer")
    expect(calls).toMatch(/byte for byte `main`'s.*nothing in it to review/)
    expect(calls).not.toMatch(/human merge|bypass actor/i)
  })

  it("tries again for five short waits before it gives up", () => {
    expect(refused.naps.trim().split("\n")).toHaveLength(5)
  })

  // workflows#149: a clean merge is not proof the files are main's. When
  // develop and main edited different hunks of one file, the merged file is
  // neither side's, and a person must see it.
  it("requests Chris and names the file when a clean merge mixes both sides of it", () => {
    const { origin, work } = makeRepos({
      refuseDevelop: true,
      developEditsOtherHunk: true,
    })
    const shim = ghShim()
    expect(runStep({ work, shim }).status).toBe(0)

    const sync = git(
      origin,
      "for-each-ref",
      "--format=%(refname:strip=2)",
      "refs/heads/sync",
    )
    const merged = git(origin, "show", `${sync}:package.json`)
    expect(merged).toContain("0.12.0")
    expect(merged).toContain('"y"')

    const calls = ghCalls(shim.log)
    expect(calls).toContain("--add-reviewer chrisgriffin")
    expect(calls).toContain("- `package.json`")
    expect(calls).not.toMatch(/byte for byte|merge lane merges it/)
    expect(calls).not.toMatch(/conflict markers still in it/i)
  })

  it("a mixed file is never pushed to develop, even where the ruleset allows it", () => {
    const { origin, work } = makeRepos({
      refuseDevelop: false,
      developEditsOtherHunk: true,
    })
    const was = git(origin, "rev-parse", "develop")
    const shim = ghShim()
    expect(runStep({ work, shim }).status).toBe(0)
    expect(git(origin, "rev-parse", "develop")).toBe(was)
    expect(ghCalls(shim.log)).toContain("pr create")
    // Waiting changes nothing for it, so the PR opens on the first round.
    expect(ghCalls(shim.naps)).toBe("")
  })

  it("a conflict opens a PR with the markers in it, at once", () => {
    const { origin, work } = makeRepos({
      refuseDevelop: false,
      developEditsSameLine: true,
    })
    const was = git(origin, "rev-parse", "develop")
    const shim = ghShim()
    expect(runStep({ work, shim }).status).toBe(0)
    const sync = git(
      origin,
      "for-each-ref",
      "--format=%(refname:strip=2)",
      "refs/heads/sync",
    )
    expect(git(origin, "show", `${sync}:package.json`)).toMatch(/^<{7} /m)
    expect(git(origin, "rev-parse", "develop")).toBe(was)
    expect(ghCalls(shim.log)).toMatch(/conflict markers still in it/)
    expect(ghCalls(shim.log)).toContain("--add-reviewer chrisgriffin")
    expect(ghCalls(shim.naps)).toBe("")
  })
})

// workflows#194: another pusher, or the caller's own GitHub App, moves
// develop between this job's fetch and its push.
describe("a develop that moves during the run (workflows#194)", () => {
  /**
   * Repos whose origin refuses this job's first push, once, as GitHub does
   * when develop moved; `move` is the shell that moves it, run in a clone.
   */
  function movedOnce(move) {
    const { origin, work } = makeRepos({ refuseDevelop: false })
    const other = tmp("sync-other-")
    git(other, "clone", "-q", origin, ".")
    git(other, "config", "user.email", "o@o")
    git(other, "config", "user.name", "o")
    const once = join(other, ".git", "moved")
    writeFileSync(
      join(work, ".git", "hooks", "pre-push"),
      [
        "#!/bin/sh",
        `[ -e "${once}" ] && exit 0`,
        `touch "${once}"`,
        "unset GIT_DIR GIT_INDEX_FILE GIT_PREFIX",
        `cd "${other}" && git checkout -q develop && ${move}`,
        "git push -q origin develop",
        "exit 0",
      ].join("\n"),
      { mode: 0o755 },
    )
    return { origin, work }
  }
  const branches = origin =>
    git(origin, "for-each-ref", "--format=%(refname:strip=2)", "refs/heads")

  it("develop moved mid-run: the merge is redone onto it, and nothing is lost or forced", () => {
    const { origin, work } = movedOnce(
      "echo late > late.txt && git add -A && git commit -qm late",
    )
    const shim = ghShim()
    expect(runStep({ work, shim }).status).toBe(0)
    expect(git(origin, "show", "develop:late.txt")).toBe("late")
    expect(git(origin, "show", "develop:package.json")).toContain("0.12.0")
    expect(git(origin, "log", "-1", "--format=%s", "develop^1")).toBe("late")
    expect(ghCalls(shim.log)).toBe("")
    expect(branches(origin)).toBe("develop\nmain")
  })

  it("develop moved into a file main changed: the new check opens a PR", () => {
    const { origin, work } = movedOnce(
      `sed -i.bak 's/"x"/"y"/' package.json && git commit -qam rename`,
    )
    const shim = ghShim()
    expect(runStep({ work, shim }).status).toBe(0)
    expect(git(origin, "show", "develop:package.json")).toContain("0.11.0")
    expect(ghCalls(shim.log)).toContain("- `package.json`")
  })

  it("main reached develop by another hand: no PR and no sync branch", () => {
    const { origin, work } = makeRepos({ refuseDevelop: true })
    // The App's push passes the ruleset, which this job's never does.
    const shim = ghShim(
      `git -C "${origin}" update-ref refs/heads/develop refs/heads/main`,
    )
    const r = runStep({ work, shim })
    expect(r.status).toBe(0)
    expect(r.stdout).toContain("develop already holds main.")
    expect(ghCalls(shim.log)).toBe("")
    expect(ghCalls(shim.naps)).toBe("nap\n")
    expect(branches(origin)).toBe("develop\nmain")
  })

  it("no push is ever forced", () => {
    const pushes = mergeStep().run.match(/push origin .*/g)
    expect(pushes).toHaveLength(2)
    for (const p of pushes) expect(p).not.toMatch(/--force|-f\b|\+/)
  })
})
