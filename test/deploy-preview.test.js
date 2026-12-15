/**
 * @jest-environment node
 *
 * `_reusable-deploy-preview.yml` — one deploy preview body for every fleet
 * site on Netlify (workflows#159). The link step's shell RUNS here with a
 * stand-in `gh` on PATH, so the address it posts is the one a reader clicks.
 */
const { execFileSync } = require("child_process")
const {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require("fs")
const { tmpdir } = require("os")
const { join } = require("path")
const yaml = require("js-yaml")

const doc = yaml.load(
  readFileSync(
    join(
      __dirname,
      "..",
      ".github",
      "workflows",
      "_reusable-deploy-preview.yml",
    ),
    "utf8",
  ),
)
const job = doc.jobs.preview
const step = id => job.steps.find(s => s.id === id || s.name === id)

const dirs = []
afterAll(() => dirs.forEach(d => rmSync(d, { recursive: true, force: true })))

/** Runs the link step for a branch on a site; returns what `gh` was asked
 *  and what the step wrote to GITHUB_OUTPUT. */
function link(branch, site) {
  const dir = mkdtempSync(join(tmpdir(), "preview-"))
  dirs.push(dir)
  const log = join(dir, "gh.log")
  const out = join(dir, "out")
  writeFileSync(out, "")
  writeFileSync(join(dir, "gh"), `#!/bin/sh\nprintf '%s\\n' "$*" >> "${log}"\n`)
  chmodSync(join(dir, "gh"), 0o755)
  execFileSync("bash", ["-e", "-c", step("link").run], {
    env: {
      PATH: `${dir}:${process.env.PATH}`,
      BRANCH: branch,
      SITE: site,
      REPO: "o/r",
      SHA: "abc",
      GITHUB_OUTPUT: out,
    },
  })
  return {
    gh: readFileSync(log, "utf8"),
    output: readFileSync(out, "utf8"),
  }
}

describe("the interface", () => {
  it("takes the site and the hook, the release token optional", () => {
    const call = doc.on.workflow_call
    expect(call.inputs.site).toMatchObject({ type: "string", required: true })
    expect(call.secrets.NETLIFY_PREVIEW_HOOK.required).toBe(true)
    expect(call.secrets.RELEASE_PR_TOKEN.required).toBe(false)
  })

  it("passes the site to the link step, and the hook only to the request", () => {
    expect(step("link").env.SITE).toBe("${{ inputs.site }}")
    const ask = step("Ask Netlify to build the branch")
    expect(ask.env.NETLIFY_PREVIEW_HOOK).toBe(
      "${{ secrets.NETLIFY_PREVIEW_HOOK }}",
    )
    expect(ask.run).toContain('--url-query "trigger_branch=$BRANCH"')
  })

  it("runs on same-repo PRs, drafts only for the release PR", () => {
    expect(job.if).toContain("github.event.pull_request.draft == false")
    expect(job.if).toContain("github.head_ref == 'release/next'")
    expect(job.if).toContain(
      "github.event.pull_request.head.repo.full_name == github.repository",
    )
    expect(job["timeout-minutes"]).toBeGreaterThan(0)
  })
})

describe("the link", () => {
  it("is the branch deploy on the caller's site", () => {
    const { gh, output } = link("108-One_logo", "vaporweather-9000")
    expect(output).toBe(
      "url=https://108-one-logo--vaporweather-9000.netlify.app\n",
    )
    expect(gh).toContain("-f state=success")
    expect(gh).toContain(
      "-f target_url=https://108-one-logo--vaporweather-9000.netlify.app",
    )
  })

  it("is an error, never a dead green link, when the label is too long", () => {
    const { gh, output } = link("b".repeat(60), "chrisgriffin-io")
    expect(output).toBe("")
    expect(gh).toContain("-f state=error")
    expect(gh).toContain("too long for a preview URL")
  })
})

describe("the release PR without RELEASE_PR_TOKEN", () => {
  it("skips with a notice instead of failing the job", () => {
    const dir = mkdtempSync(join(tmpdir(), "preview-"))
    dirs.push(dir)
    const out = join(dir, "out")
    writeFileSync(out, "")
    writeFileSync(join(dir, "gh"), "#!/bin/sh\nexit 1\n")
    chmodSync(join(dir, "gh"), 0o755)
    const log = execFileSync("bash", ["-e", "-c", step("point").run], {
      env: {
        PATH: `${dir}:${process.env.PATH}`,
        GH_TOKEN: "",
        BRANCH: "release-preview",
        REPO: "o/r",
        PR_NUMBER: "1",
        SHA: "abc",
        GITHUB_OUTPUT: out,
      },
    }).toString()
    expect(log).toContain("::notice::No RELEASE_PR_TOKEN passed")
    expect(readFileSync(out, "utf8")).toBe("skip=true\n")
  })

  it("gates every later step on the point step's skip", () => {
    for (const name of ["Ask Netlify to build the branch", "link"]) {
      expect(step(name).if).toBe("steps.point.outputs.skip != 'true'")
    }
  })
})
