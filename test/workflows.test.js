/**
 * @jest-environment node
 *
 * Every `_reusable-*.yml` here is a `workflow_call` body some repo's thin
 * stub calls (chrisgriffin/ops#439; moved here in ops#1683 so a public repo
 * can call it). Pinned here: each body's interface, that no workflow or
 * action here dispatches a sweep by type, this repo's own stubs, and the
 * rules every file in `.github/` follows (a timeout on every job, a full
 * commit SHA on every GitHub-owned action). What a body's shell does is
 * pinned beside it in the other suites.
 */
const {
  chmodSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} = require("fs")
const { spawnSync } = require("child_process")
const { join } = require("path")
const yaml = require("js-yaml")
const { tmp } = require("./tmp")

const ROOT = join(__dirname, "..")
const WORKFLOWS = join(ROOT, ".github", "workflows")
const ACTIONS = join(ROOT, ".github", "actions")
const read = name => readFileSync(join(WORKFLOWS, name), "utf8")
const load = name => yaml.load(read(name))

const BODIES = [
  "_reusable-claude-mention.yml",
  "_reusable-create-github-release.yml",
  "_reusable-deploy-pages.yml",
  "_reusable-deploy-preview.yml",
  "_reusable-metrics-snapshot.yml",
  "_reusable-node-ci.yml",
  "_reusable-release-pr.yml",
  "_reusable-sync-main-to-develop.yml",
]
const FILES = readdirSync(WORKFLOWS)
  .filter(f => f.endsWith(".yml"))
  .sort()

describe("every _reusable-*.yml is a workflow_call body", () => {
  it("the list is the directory, so a new body is covered the day it lands", () => {
    expect(FILES.filter(f => f.startsWith("_reusable-"))).toEqual(BODIES)
  })

  test.each(BODIES)("%s triggers on workflow_call only", name => {
    expect(Object.keys(load(name).on)).toEqual(["workflow_call"])
  })

  // The caller passes what the body needs by name (ops#1685): a body that
  // declares nothing leaves `secrets: inherit` as the only way to call it,
  // which hands every secret of a public repo to a workflow in another one.
  // A body that reads no secret but the run's own GITHUB_TOKEN declares none.
  const NO_SECRETS = ["_reusable-deploy-pages.yml"]
  test.each(NO_SECRETS)("%s reads no secret at all", name => {
    expect(load(name).on.workflow_call.secrets).toBeUndefined()
    expect(read(name)).not.toMatch(/secrets\./)
  })
  test.each(BODIES.filter(b => !NO_SECRETS.includes(b)))(
    "%s declares its secrets by name",
    name => {
      const secrets = load(name).on.workflow_call.secrets
      expect(Object.keys(secrets || {}).length).toBeGreaterThan(0)
      for (const [key, spec] of Object.entries(secrets)) {
        expect(key).toMatch(/^[A-Z][A-Z0-9_]*$/)
        expect(typeof spec.description).toBe("string")
      }
    },
  )

  // A public caller cannot `uses:` a private repo's workflow or action
  // (ops#440): the gate script is cloned with a token instead.
  test.each(FILES)("%s names nothing under chrisgriffin/ops/.github", name => {
    expect(read(name)).not.toContain("chrisgriffin/ops/.github")
  })

  it("_reusable-claude-mention.yml declares a required `target` input", () => {
    const inputs = load("_reusable-claude-mention.yml").on.workflow_call.inputs
    expect(inputs.target).toMatchObject({ required: true, type: "string" })
  })
})

// No caller is on `v1`, so no workflow or action here dispatches one of the
// operator's sweeps by type: the `dispatch-sweep` action is gone. The PR
// loop's gate starts from the loop App's webhook, so no action here runs it.
// The scan reads what the spec's Runnable line greps: every file under
// `.github/`, actions included, and the README.
describe("no sweep dispatch", () => {
  const GITHUB = join(ROOT, ".github")
  const SCANNED = [
    ...readdirSync(GITHUB, { recursive: true })
      .map(f => join(".github", String(f)))
      .filter(f => statSync(join(ROOT, f)).isFile()),
    "README.md",
  ].sort()

  it("the actions directory holds npm-publish, repo-standard, setup-npm and vscode-publish only", () => {
    expect(readdirSync(ACTIONS).sort()).toEqual([
      "npm-publish",
      "repo-standard",
      "setup-npm",
      "vscode-publish",
    ])
  })

  it("the scan reaches every action's files, not only the workflows", () => {
    expect(SCANNED).toContain(
      join(".github", "actions", "setup-npm", "action.yml"),
    )
    expect(SCANNED).toContain(
      join(".github", "actions", "repo-standard", "templates", "releasing.md"),
    )
    expect(SCANNED).toContain(join(".github", "workflows", FILES[0]))
  })

  test.each(SCANNED)("%s names neither dispatch-sweep nor a sweep type", f => {
    expect(readFileSync(join(ROOT, f), "utf8")).not.toMatch(
      /dispatch-sweep|sweep-conflicts|sweep-red-ci/,
    )
  })
})

describe("this repo's own stubs call the bodies here at develop (README § Versions)", () => {
  test.each([["claude-mention.yml", "_reusable-claude-mention.yml"]])(
    "%s uses chrisgriffin/workflows/.github/workflows/%s@develop",
    (stub, body) => {
      const jobs = Object.values(load(stub).jobs)
      expect(jobs).toHaveLength(1)
      expect(jobs[0].uses).toBe(
        `chrisgriffin/workflows/.github/workflows/${body}@develop`,
      )
    },
  )

  // A stub hands the body only what it names (workflows#51): `inherit` would
  // pass every secret this public repo holds to the called workflow, and a
  // name the body does not declare fails the run at startup with zero jobs.
  const STUBS = FILES.filter(f => !f.startsWith("_reusable-"))
  const calls = STUBS.flatMap(stub =>
    Object.values(load(stub).jobs)
      .filter(job => job.uses)
      .map(job => [stub, job]),
  )

  test.each(calls)(
    "%s passes its secrets by name, each one the body declares (workflows#51)",
    (_, job) => {
      expect(job.secrets).not.toBe("inherit")
      const body = job.uses.match(/\/(_reusable-[^@/]+\.yml)@/)[1]
      const declared = Object.keys(load(body).on.workflow_call.secrets || {})
      for (const name of Object.keys(job.secrets || {}))
        expect(declared).toContain(name)
    },
  )

  // Decision 2 of the plan (ops#3015): develop is this repo's live branch,
  // and nothing here cuts a release.
  it("cuts no release: no release, create-release or sync stub, no changelog", () => {
    expect(FILES).toEqual([...BODIES, "build-check.yml", "claude-mention.yml"])
    expect(() => readFileSync(join(ROOT, "CHANGELOG.md"))).toThrow()
  })

  // A plain job's check-run is the job name alone, never `<workflow> / <job>`;
  // only a `uses:` call reports as `<caller> / <callee>`. The ruleset requires
  // `build / ci`, so the job carries that as its `name:`; without it every PR
  // into develop stayed BLOCKED after CI and the Evaluator passed.
  it("build-check.yml's plain job is named `build / ci`, the check the ruleset requires", () => {
    const wf = load("build-check.yml")
    expect(Object.keys(wf.jobs)).toEqual(["ci"])
    expect(wf.jobs.ci.name).toBe("build / ci")
    expect(wf.jobs.ci["runs-on"]).toBeDefined()
  })

  // workflows#66: actionlint v1.7.12 rejects `concurrency.queue`, which
  // GitHub accepts. The lint ignores that one message and nothing wider.
  it("actionlint ignores only the unknown `queue` concurrency key", () => {
    const lint = load("build-check.yml").jobs.ci.steps.find(
      s => s.name === "Lint every workflow",
    ).run
    const ignores = [...lint.matchAll(/-ignore '([^']+)'/g)].map(m => m[1])
    expect(ignores).toEqual([
      'unexpected key "queue" for "concurrency" section',
    ])
  })

  // actionlint reads no action, so a script moved from a body into one would
  // lose its shellcheck (#205). `shellcheck` is stubbed: it keeps its stdin.
  test.each([
    [0, /^$/],
    [1, /::error file=\.github\/actions\/vscode-publish\/action\.yml::/],
  ])(
    "shellchecks every action's scripts, and exits %i with it",
    (code, out) => {
      const { run } = load("build-check.yml").jobs.ci.steps.find(
        s => s.name === "Shellcheck every action",
      )
      const bin = tmp("shellcheck-")
      writeFileSync(
        join(bin, "shellcheck"),
        `#!/bin/sh\ncat >> "${bin}/seen"\nexit ${code}\n`,
      )
      chmodSync(join(bin, "shellcheck"), 0o755)
      const r = spawnSync("bash", ["-e", "-c", run], {
        cwd: ROOT,
        encoding: "utf8",
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
      })
      expect(r.status).toBe(code)
      expect(r.stdout).toMatch(out)
      const seen = readFileSync(join(bin, "seen"), "utf8")
      for (const a of readdirSync(ACTIONS))
        for (const { run: script } of yaml.load(
          readFileSync(join(ACTIONS, a, "action.yml"), "utf8"),
        ).runs.steps)
          if (script) expect(seen).toContain(script.trim().split("\n").at(-1))
    },
  )
})

// Every body's checkout persists no credential (ops#1685), so git holds no
// token: a fetch or push that does not carry its own header asks for a
// username, and on a private caller dies with exit 128 (ops#1702). A public
// caller's anonymous fetch succeeds, which is how the release PR's fetch
// passed this repo's own run and failed every private target's.
describe("every git call that reaches the remote carries its own credential", () => {
  const calls = BODIES.flatMap(file =>
    Object.values(load(file).jobs)
      .flatMap(job => job.steps || [])
      .flatMap(s => (s.run || "").split("\n"))
      .filter(l => !l.trim().startsWith("#"))
      .filter(l => /\bgit\b.*\b(fetch|push|pull|ls-remote|clone)\b/.test(l))
      .map(l => [`${file}: ${l.trim()}`, l]),
  )

  it("finds the git calls", () => {
    expect(calls.length).toBeGreaterThan(3)
  })

  test.each(calls)("%s", (_, line) => {
    expect(line).toContain('-c "http.extraheader=AUTHORIZATION: basic $AUTH"')
  })
})

// A job with no `timeout-minutes` inherits GitHub's six-hour default; one
// hung release step billed 1,824 minutes in a 48-hour window before ops#450.
// `uses:` jobs are exempt because GitHub rejects the key on them.
describe("every runs-on job declares timeout-minutes (ops#450)", () => {
  const jobs = FILES.flatMap(file =>
    Object.entries(load(file).jobs || {})
      .filter(([, job]) => job["runs-on"])
      .map(([name, job]) => [`${file} › ${name}`, job]),
  )

  it("finds the runs-on jobs", () => {
    expect(jobs.length).toBeGreaterThan(5)
  })

  test.each(jobs)("%s", (_, job) => {
    expect(typeof job["timeout-minutes"]).toBe("number")
  })
})

// `ubuntu-slim` is one core at a third of the price, ends a job at 15 minutes
// and has no browser or Docker. A body's runner is a choice, so each is named.
describe("which jobs run on ubuntu-slim (#191)", () => {
  const RELEASE_PR =
    "${{ inputs.extra_build_command == '' && 'ubuntu-slim' || 'ubuntu-latest' }}"
  const RUNNERS = {
    "_reusable-claude-mention.yml › dispatch": "ubuntu-slim",
    "_reusable-create-github-release.yml › marketplace": "ubuntu-latest",
    "_reusable-create-github-release.yml › release": "ubuntu-latest",
    "_reusable-create-github-release.yml › republish": "ubuntu-latest",
    "_reusable-deploy-pages.yml › build": "ubuntu-latest",
    "_reusable-deploy-pages.yml › deploy": "ubuntu-latest",
    "_reusable-deploy-preview.yml › preview": "ubuntu-slim",
    "_reusable-metrics-snapshot.yml › snapshot": "ubuntu-latest",
    "_reusable-node-ci.yml › ci": "ubuntu-latest",
    "_reusable-release-pr.yml › release-pr": RELEASE_PR,
    "_reusable-sync-main-to-develop.yml › sync": "ubuntu-slim",
  }
  const jobs = BODIES.flatMap(file =>
    Object.entries(load(file).jobs).map(([name, job]) => [
      `${file} › ${name}`,
      job,
    ]),
  )

  it("every body's job runs where the list says", () => {
    expect(
      Object.fromEntries(jobs.map(([name, job]) => [name, job["runs-on"]])),
    ).toEqual(RUNNERS)
  })

  test.each(jobs.filter(([, job]) => job["runs-on"].includes("ubuntu-slim")))(
    "%s ends before the runner's 15-minute limit",
    (_, job) => {
      expect(job["timeout-minutes"]).toBeLessThan(15)
    },
  )

  it("an unset extra_build_command reads as '', the slim side", () => {
    const { extra_build_command: input } = load("_reusable-release-pr.yml").on
      .workflow_call.inputs
    expect(input.default).toBe("")
  })
})

// ops#1685 — every GitHub-owned action is pinned to a full commit SHA, with
// the version it is in a trailing comment so a bump reads as one.
describe("every GitHub-owned action is pinned to a full commit SHA", () => {
  const lines = [
    ...FILES.map(f => [`.github/workflows/${f}`, read(f)]),
    ...readdirSync(ACTIONS).map(a => [
      `.github/actions/${a}/action.yml`,
      readFileSync(join(ACTIONS, a, "action.yml"), "utf8"),
    ]),
  ].flatMap(([file, text]) =>
    text
      .split("\n")
      .filter(l => /^\s*-?\s*uses:\s*(actions|github)\//.test(l))
      .map(l => [`${file}: ${l.trim()}`, l.trim()]),
  )

  it("finds the uses lines", () => {
    expect(lines.length).toBeGreaterThan(5)
  })

  test.each(lines)("%s", (_, line) => {
    expect(line).toMatch(/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/)
  })
})
