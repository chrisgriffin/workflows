/**
 * @jest-environment node
 *
 * `.github/actions/dispatch-sweep` — starts ops's conflict sweep. Runs the
 * action's own shell with a stub `gh` on PATH, so what is asserted is what
 * the step does, not what its text says.
 */
const { readFileSync, writeFileSync, mkdtempSync, chmodSync } = require("fs")
const { spawnSync } = require("child_process")
const { join } = require("path")
const os = require("os")
const yaml = require("js-yaml")

const ACTION = join(
  __dirname,
  "..",
  ".github",
  "actions",
  "dispatch-sweep",
  "action.yml",
)
const step = yaml
  .load(readFileSync(ACTION, "utf8"))
  .runs.steps.find(s => s.run?.includes("gh workflow run"))

function run({ token, ghExit = 0, type = "sweep-conflicts", pr = "" }) {
  const dir = mkdtempSync(join(os.tmpdir(), "dispatch-sweep-"))
  const calls = join(dir, "calls")
  writeFileSync(calls, "")
  const gh = join(dir, "gh")
  writeFileSync(
    gh,
    `#!/usr/bin/env bash\necho "$*" >> "${calls}"\nexit ${ghExit}\n`,
  )
  chmodSync(gh, 0o755)
  const r = spawnSync("bash", ["-c", step.run], {
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      GH_TOKEN: token,
      SWEEP_TYPE: type,
      SWEEP_PR: pr,
      GITHUB_REPOSITORY: "chrisgriffin/token-atlas",
    },
    encoding: "utf8",
  })
  return {
    status: r.status,
    out: r.stdout + r.stderr,
    calls: readFileSync(calls, "utf8").trim(),
  }
}

describe("#69 dispatch-sweep — a caller with no token still gets its release PR", () => {
  it("passes the step token through as GH_TOKEN", () => {
    expect(step.env.GH_TOKEN).toBe("${{ inputs.token }}")
  })

  it("with no token, exits 0 so the Release PR job goes on", () => {
    const r = run({ token: "" })
    expect(r.status).toBe(0)
    expect(r.calls).toBe("")
  })

  it("with no token, warns that the sweep was not started and names the missing secret", () => {
    const r = run({ token: "" })
    expect(r.out).toMatch(/^::warning::.*sweep-conflicts sweep.*not started/im)
    expect(r.out).toMatch(/^::warning::.*OPS_GH_TOKEN/m)
    expect(r.out).not.toMatch(/::error::/)
  })

  it("#93 with a token, dispatches ops's conflict sweep for the calling repo alone", () => {
    const r = run({ token: "t" })
    expect(r.status).toBe(0)
    expect(r.calls).toBe(
      "workflow run stale-grade-sweep.yml --repo chrisgriffin/ops --ref develop -f sweep_type=sweep-conflicts -f sweep_repo=chrisgriffin/token-atlas",
    )
    expect(r.out).not.toMatch(/::warning::/)
  })

  it("with a token, a failed dispatch still fails the step", () => {
    const r = run({ token: "t", ghExit: 1 })
    expect(r.status).not.toBe(0)
  })
})

describe("#59 dispatch-sweep — any sweep type, scoped to a PR when given one", () => {
  const action = yaml.load(readFileSync(ACTION, "utf8"))

  it("takes a type that defaults to the conflict sweep, and an optional PR, as env", () => {
    expect(action.inputs.type.default).toBe("sweep-conflicts")
    expect(action.inputs.pr.default).toBe("")
    expect(step.env.SWEEP_TYPE).toBe("${{ inputs.type }}")
    expect(step.env.SWEEP_PR).toBe("${{ inputs.pr }}")
  })

  it("sends the red-CI sweep scoped to the PR", () => {
    const r = run({ token: "t", type: "sweep-red-ci", pr: "12" })
    expect(r.calls).toBe(
      "workflow run stale-grade-sweep.yml --repo chrisgriffin/ops --ref develop -f sweep_type=sweep-red-ci -f sweep_repo=chrisgriffin/token-atlas -f sweep_pr=12",
    )
  })

  it("with no token, the warning names the sweep it did not start", () => {
    const r = run({ token: "", type: "sweep-red-ci", pr: "12" })
    expect(r.out).toMatch(/^::warning::The sweep-red-ci sweep .*not started/m)
  })
})
