/**
 * @jest-environment node
 *
 * #85 — `_reusable-claude-mention.yml`'s `Dispatch the groom` step, run as
 * its own shell with a stub `gh` on PATH. GitHub answers a token that cannot
 * see chrisgriffin/ops with a 404 on the workflow URL, the same answer it
 * once gave for a groom-on-open.yml not yet deployed, so no 404 may warn and
 * pass: every dispatch failure fails the step.
 */
const { readFileSync, writeFileSync, mkdtempSync, chmodSync } = require("fs")
const { spawnSync } = require("child_process")
const { join } = require("path")
const os = require("os")
const yaml = require("js-yaml")

const doc = yaml.load(
  readFileSync(
    join(
      __dirname,
      "..",
      ".github",
      "workflows",
      "_reusable-claude-mention.yml",
    ),
    "utf8",
  ),
)
const groom = doc.jobs.dispatch.steps.find(s => s.name === "Dispatch the groom")

function run({ token, ghExit = 0, ghOut = "" }) {
  const dir = mkdtempSync(join(os.tmpdir(), "groom-access-"))
  const calls = join(dir, "calls")
  writeFileSync(calls, "")
  const gh = join(dir, "gh")
  writeFileSync(
    gh,
    `#!/usr/bin/env bash\necho "$*" >> "${calls}"\nprintf '%s\\n' ${JSON.stringify(ghOut)} >&2\nexit ${ghExit}\n`,
  )
  chmodSync(gh, 0o755)
  const r = spawnSync("bash", ["-c", groom.run], {
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      GH_TOKEN: token,
      TARGET: "token-atlas",
      ISSUE: "42",
    },
    encoding: "utf8",
  })
  return {
    status: r.status,
    out: r.stdout + r.stderr,
    calls: readFileSync(calls, "utf8").trim(),
  }
}

describe("#85 the groom dispatch fails on any dispatch error", () => {
  it("#85 a 404 on the groom-on-open.yml URL (a token that cannot see the operator) fails the step with no warning", () => {
    const r = run({
      token: "t",
      ghExit: 1,
      ghOut:
        "HTTP 404: Not Found (https://api.github.com/repos/chrisgriffin/ops/actions/workflows/groom-on-open.yml)",
    })
    expect(r.status).not.toBe(0)
    expect(r.out).not.toMatch(/::warning::/)
  })

  it("a dispatch that succeeds exits 0 with neither a warning nor an error", () => {
    const r = run({ token: "t" })
    expect(r.status).toBe(0)
    expect(r.calls).toBe(
      "workflow run groom-on-open.yml --repo chrisgriffin/ops --ref develop -f target=token-atlas -f issue=42",
    )
    expect(r.out).not.toMatch(/::(warning|error)::/)
  })

  it("a missing token fails with its own error naming OPS_GH_TOKEN", () => {
    const r = run({ token: "" })
    expect(r.status).not.toBe(0)
    expect(r.calls).toBe("")
    expect(r.out).toMatch(/^::error::OPS_GH_TOKEN is not set/m)
  })
})
