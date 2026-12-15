/**
 * @jest-environment node
 *
 * `_reusable-deploy-preview.yml` — one deploy preview body for every fleet
 * site on Netlify (workflows#159). Previews are Netlify branch deploys started
 * by a build hook, because the Personal plan blocks git-triggered builds of
 * cgio-agent commits. Each step's shell RUNS here with stand-in `gh` and
 * `curl` on PATH, so the address it posts is the one a reader clicks and the
 * description it writes is the one a reader sees.
 */
const { execFileSync } = require("child_process")
const {
  chmodSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require("fs")
const { tmpdir } = require("os")
const { join } = require("path")
const yaml = require("js-yaml")

const workflow = yaml.load(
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
const job = workflow.jobs.preview
const step = id => job.steps.find(s => s.id === id || s.name === id)

const dirs = []
const tmp = prefix => {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}
afterAll(() => dirs.forEach(d => rmSync(d, { recursive: true, force: true })))

// Runs a step's script under the runner's default shell (`bash -e`, no
// pipefail, as the run log shows), with stand-in commands written into a temp
// bin ahead of PATH, and returns that dir. Each stub can append to $LOG, kept
// in the dir.
const runStep = (name, env, stubs) => {
  const bin = tmp("deploy-preview-")
  for (const [command, script] of Object.entries(stubs)) {
    writeFileSync(join(bin, command), `#!/bin/bash\n${script}\n`)
    chmodSync(join(bin, command), 0o755)
  }
  execFileSync("bash", ["--noprofile", "--norc", "-e", "-c", step(name).run], {
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      GITHUB_OUTPUT: join(bin, "output"),
      LOG: join(bin, "log"),
      DIR: bin,
      ...env,
    },
    timeout: 10_000,
  })
  return bin
}

const read = (bin, file) =>
  existsSync(join(bin, file)) ? readFileSync(join(bin, file), "utf8") : ""

// A stand-in `gh` that writes each call's arguments, one per line, to its
// own `gh.<pid>` file in the dir, since a pipeline runs two at once. A
// PATCH's input goes to `patched`; any other call answers with $PR.
const GH = `printf '%s\\n' "$@" > "$DIR/gh.$$"
case " $* " in
  *" PATCH "*) cat > "$DIR/patched" ;;
  *) printf '%s' "$PR" ;;
esac`

// Each `gh` call's arguments, sorted, so a pipeline's order does not matter.
const ghCalls = bin =>
  readdirSync(bin)
    .filter(f => f.startsWith("gh."))
    .map(f => read(bin, f).trim().split("\n"))
    .sort()

// Runs the link step for a branch on a site and returns the arguments it
// passed `gh`, and the URL it handed the later steps.
const postStatus = (branch, site) => {
  const bin = runStep(
    "Link the preview on the PR",
    { BRANCH: branch, SITE: site, REPO: "owner/repo", SHA: "abc123" },
    { gh: GH },
  )
  return { args: ghCalls(bin)[0], output: read(bin, "output") }
}

const HEAD = "a".repeat(40)
const URL = "https://1784-preview-link-comment--chrisgriffin-io.netlify.app"

const describeStep = (pr, gh = GH) =>
  runStep(
    "Write the preview into the PR description",
    { REPO: "owner/repo", PR_NUMBER: "7", URL, SHA: HEAD, PR: pr },
    { gh },
  )

// Runs the description step over a PR body and returns the body it wrote.
const describePr = body => {
  const bin = describeStep(JSON.stringify({ number: 7, body }))
  expect(ghCalls(bin)).toEqual([
    ["api", "-X", "PATCH", "repos/owner/repo/pulls/7", "--input", "-"],
    ["api", "repos/owner/repo/pulls/7"],
  ])
  return JSON.parse(read(bin, "patched")).body
}

const section = sha =>
  `<!-- deploy-preview:start -->\n## Preview\n\n${URL}\n\nBuilt from ${sha}.\n<!-- deploy-preview:end -->`

const PR_BODY =
  "## Description\n\nCloses #7 — the link, ✅ ünïcode.\n\n## Notes\n\n- one"

// What a description gains when it has no section yet: a rule, then the section.
const appended = sha => `\n\n---\n\n${section(sha)}`

describe("the interface", () => {
  it("takes the site and the hook, the release token optional", () => {
    const call = workflow.on.workflow_call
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

  it("gives up on a wait a failed build would never end", () => {
    expect(job["timeout-minutes"]).toBeGreaterThan(0)
  })
})

describe("deploy-preview workflow", () => {
  // Evaluates the job's `if:` as JavaScript: it uses only ==, !=, && and ||
  // over github.* fields and quoted strings. GitHub's == and != compare
  // strings ignoring case, so every string, field and literal alike, is
  // lowercased before the strict JavaScript comparison.
  const lowercase = value =>
    typeof value === "string"
      ? value.toLowerCase()
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value).map(([k, v]) => [k, lowercase(v)]),
          )
        : value
  const runsFor = ({
    draft = false,
    branch = "feature",
    fork = false,
    actor = "cgio-agent",
  }) =>
    new Function(
      "github",
      `return ${job.if
        .replace(/'[^']*'/g, literal => literal.toLowerCase())
        .replace(/!=/g, "!==")
        .replace(/([^!=])==/g, "$1===")}`,
    )(
      lowercase({
        repository: "chrisgriffin/chrisgriffin.io",
        actor,
        head_ref: branch,
        event: {
          pull_request: {
            draft,
            head: {
              repo: {
                full_name: fork
                  ? "someone/fork"
                  : "chrisgriffin/chrisgriffin.io",
              },
            },
          },
        },
      }),
    )

  it("previews a ready PR and the release PR even as a draft", () => {
    expect(runsFor({})).toBe(true)
    expect(runsFor({ draft: true, branch: "release/next" })).toBe(true)
  })

  it("matches the release branch and the actor ignoring case, as GitHub does", () => {
    expect(runsFor({ draft: true, branch: "Release/Next" })).toBe(true)
    expect(runsFor({ draft: true, branch: "RELEASE/NEXT" })).toBe(true)
    expect(runsFor({ draft: true, branch: "Release/Nextish" })).toBe(false)
    expect(runsFor({ actor: "Dependabot[bot]" })).toBe(false)
  })

  it("skips other drafts, forks and Dependabot, which have no secret", () => {
    expect(runsFor({ draft: true })).toBe(false)
    expect(runsFor({ draft: true, branch: "release/nextish" })).toBe(false)
    expect(runsFor({ fork: true, branch: "release/next" })).toBe(false)
    expect(runsFor({ actor: "dependabot[bot]" })).toBe(false)
  })

  // Evaluates the job's BRANCH expression (`a == 'b' && 'c' || d`) the way
  // runsFor evaluates its `if:`.
  const buildBranch = headRef =>
    new Function(
      "github",
      `return ${job.env.BRANCH.replace(/^\$\{\{|\}\}$/g, "").replace(
        /([^!=])==/g,
        "$1===",
      )}`,
    )({ head_ref: headRef })

  it("builds the release PR as release-preview, every other PR as its own branch (chrisgriffin.io#1814)", () => {
    expect(buildBranch("release/next")).toBe("release-preview")
    expect(buildBranch("1814-release-preview-branch")).toBe(
      "1814-release-preview-branch",
    )
    expect(buildBranch("release/nextish")).toBe("release/nextish")
  })

  it("points release-preview at the release PR's head before asking Netlify (chrisgriffin.io#1814)", () => {
    const names = job.steps.map(s => s.name)
    const point = job.steps[0]
    expect(names.slice(0, 2)).toEqual([
      "Point release-preview at the release PR's head",
      "Ask Netlify to build the branch",
    ])
    expect(point.if).toBe("github.head_ref == 'release/next'")
    expect(point.env.GH_TOKEN).toBe("${{ secrets.RELEASE_PR_TOKEN }}")
  })

  // Runs the ref step with a stand-in `gh` whose PR read answers with $LIVE
  // and whose PATCH runs `patch` (`exit 1` when the ref does not exist).
  const pointStep = (live, patch = "", token = "t") =>
    runStep(
      "Point release-preview at the release PR's head",
      {
        BRANCH: "release-preview",
        REPO: "owner/repo",
        PR_NUMBER: "7",
        SHA: HEAD,
        LIVE: live,
        GH_TOKEN: token,
      },
      {
        gh: `printf '%s\\n' "$@" > "$DIR/gh.$$"
case " $* " in
  *" PATCH "*) ${patch || ":"} ;;
  *" repos/owner/repo/pulls/7 "*) printf '%s\\n' "$LIVE" ;;
esac`,
      },
    )

  const READ_PR = ["api", "repos/owner/repo/pulls/7", "--jq", ".head.sha"]

  it.each([
    ["moves release-preview when it exists (chrisgriffin.io#1814)", "", 2],
    [
      "creates release-preview when it does not (chrisgriffin.io#1814)",
      "exit 1",
      3,
    ],
  ])("%s", (_, patch, count) => {
    const bin = pointStep(HEAD, patch)
    const calls = ghCalls(bin)
    expect(calls).toHaveLength(count)
    expect(calls).toContainEqual(READ_PR)
    expect(read(bin, "output")).toBe("")
    expect(calls).toContainEqual([
      "api",
      "-X",
      "PATCH",
      "repos/owner/repo/git/refs/heads/release-preview",
      "-f",
      `sha=${HEAD}`,
      "-F",
      "force=true",
    ])
    if (patch)
      expect(calls).toContainEqual([
        "api",
        "repos/owner/repo/git/refs",
        "-f",
        "ref=refs/heads/release-preview",
        "-f",
        `sha=${HEAD}`,
      ])
  })

  it("leaves release-preview alone when a re-run's head is no longer the PR's (chrisgriffin.io#1814)", () => {
    const bin = pointStep("b".repeat(40))
    expect(ghCalls(bin)).toEqual([READ_PR])
    expect(read(bin, "output")).toBe("skip=true\n")
  })

  it("skips the release PR's preview, without a call, when the caller passes no RELEASE_PR_TOKEN", () => {
    const bin = pointStep(HEAD, "", "")
    expect(ghCalls(bin)).toEqual([])
    expect(read(bin, "output")).toBe("skip=true\n")
  })

  it("requests and links nothing once the ref step skips (chrisgriffin.io#1814)", () => {
    for (const name of [
      "Ask Netlify to build the branch",
      "Link the preview on the PR",
    ])
      expect(step(name).if).toBe("steps.point.outputs.skip != 'true'")
    expect(job.steps[0].id).toBe("point")
  })

  it("grants only what the status and the description need", () => {
    expect(workflow.permissions).toEqual({})
    expect(job.permissions).toEqual({
      statuses: "write",
      "pull-requests": "write",
    })
  })

  it("cancels a run waiting on a commit a newer push replaced", () => {
    expect(workflow.concurrency).toEqual({
      group: "deploy-preview-${{ github.event.pull_request.number }}",
      "cancel-in-progress": true,
    })
  })

  // A DNS label stops at 63 characters: `<slug>--<site>` must fit, so the
  // longest branch that links is 61 minus the site's length.
  it.each([
    ["a spec branch", "20261104-235704-pr-deploy-previews", "chrisgriffin-io"],
    ["a branch with a slash and capitals", "Fix/Header_Nav", "chrisgriffin-io"],
    ["a branch with an underscore", "108-One_logo", "vaporweather-9000"],
    ["a branch of exactly 46 characters", "a".repeat(46), "chrisgriffin-io"],
    ["a branch of exactly 44 characters", "a".repeat(44), "vaporweather-9000"],
  ])("links %s to its Netlify branch subdomain on %s", (_, branch, site) => {
    const { args, output } = postStatus(branch, site)
    const slug = branch.toLowerCase().replace(/[^a-z0-9-]/g, "-")
    const url = `https://${slug}--${site}.netlify.app`
    expect(args).toContain("state=success")
    expect(args).toContain(`target_url=${url}`)
    expect(output).toBe(`url=${url}\n`)
  })

  it.each([
    ["47 characters", "a".repeat(47), "chrisgriffin-io"],
    ["45 characters", "a".repeat(45), "vaporweather-9000"],
    [
      "a long spec branch",
      "20261104-235704-an-unusually-long-spec-branch-name",
      "chrisgriffin-io",
    ],
  ])(
    "posts no link for a branch of %s on %s, past DNS's label limit",
    (_, branch, site) => {
      const { args, output } = postStatus(branch, site)
      expect(args).toContain("state=error")
      expect(args).toContain(
        "description=No link: the branch name is too long for a preview URL.",
      )
      expect(args.some(a => a.startsWith("target_url="))).toBe(false)
      expect(output).toBe("")
    },
  )

  it("waits and writes only when the branch has a preview URL", () => {
    const later = job.steps.slice(-2)
    expect(later.map(s => s.name)).toEqual([
      "Wait for Netlify to build the head",
      "Write the preview into the PR description",
    ])
    for (const s of later) expect(s.if).toBe("steps.link.outputs.url")
  })

  it("waits until the preview reports the head sha, not an older build", () => {
    // The stand-in curl serves an older build twice, then the head.
    const bin = runStep(
      "Wait for Netlify to build the head",
      { URL, SHA: HEAD, SERVED: `${"b".repeat(40)} ${"b".repeat(40)} ${HEAD}` },
      {
        curl: `echo "$@" >> "$LOG"
ref=$(echo $SERVED | cut -d' ' -f$(grep -c '' "$LOG"))
printf 'HTTP/2 200\\r\\nx-commit-ref: %s\\r\\n\\r\\n' "$ref"`,
        sleep: ":",
      },
    )
    const calls = read(bin, "log").trim().split("\n")
    expect(calls).toHaveLength(3)
    expect(calls[0]).toContain(`${URL}/`)
  })

  it("appends the preview section to the end of a description that has none", () => {
    const body = describePr(`${PR_BODY}\n\n`)
    expect(body).toBe(`${PR_BODY}${appended(HEAD)}`)
    // The gate still finds `## Description` first.
    expect(body.match(/^#{1,6}\s+(.*?)\s*#*\s*$/m)?.[1]).toBe("Description")
  })

  it("replaces only the marked section on a later push, never adding a second", () => {
    const after = "\n\nAdded below it by hand. 🎉\n"
    const body = describePr(`${PR_BODY}\n\n${section("b".repeat(40))}${after}`)
    expect(body).toBe(`${PR_BODY}\n\n${section(HEAD)}${after}`)
    expect(body.split("<!-- deploy-preview:start -->")).toHaveLength(2)
  })

  it("never cuts into a description that quotes the markers in its text", () => {
    const quoted = `${PR_BODY}\n\n- between \`<!-- deploy-preview:start -->\` and \`<!-- deploy-preview:end -->\` markers`
    expect(describePr(quoted)).toBe(`${quoted}${appended(HEAD)}`)
  })

  it("replaces a section whose lines end in CRLF, as a browser edit leaves them", () => {
    const crlf = section("b".repeat(40)).replace(/\n/g, "\r\n")
    expect(describePr(`${PR_BODY}\r\n\r\n${crlf}\r\n`)).toBe(
      `${PR_BODY}\r\n\r\n${section(HEAD)}\n`,
    )
  })

  it("leaves a stray start marker's text alone and appends a whole section", () => {
    const stray = `${PR_BODY}\n<!-- deploy-preview:start --> and words after it`
    expect(describePr(stray)).toBe(`${stray}${appended(HEAD)}`)
  })

  it("never pairs a stray start marker on its own line with a later section's end", () => {
    const stray = `${PR_BODY}\n<!-- deploy-preview:start -->\n\nKept text.`
    const first = describePr(stray)
    expect(first).toBe(`${stray}${appended(HEAD)}`)
    const next = "c".repeat(40)
    expect(describePr(first.replace(section(HEAD), section(next)))).toBe(first)
  })

  it("never pairs the section with a stray end marker below it", () => {
    const tail = "\n\nKept text.\n<!-- deploy-preview:end -->\n\nMore."
    const body = `${PR_BODY}\n\n${section("b".repeat(40))}${tail}`
    expect(describePr(body)).toBe(`${PR_BODY}\n\n${section(HEAD)}${tail}`)
  })

  it.each([
    ["backticks", "```md", "```"],
    ["tildes", "~~~~", "~~~~"],
  ])(
    "leaves markers shown inside a code block fenced with %s alone",
    (_, open, close) => {
      const shown = `${PR_BODY}\n\n${open}\n${section("b".repeat(40))}\n${close}`
      expect(describePr(shown)).toBe(`${shown}${appended(HEAD)}`)
    },
  )

  it("keeps the start marker when a trailing owner-action section is stripped", () => {
    // The PR loop strips such a section down to the next heading or `---`
    // rule, so the start marker has to sit after one or the strip takes it.
    const needs = `${PR_BODY}\n\n## Needs from Chris\n\n- [ ] something`
    const body = describePr(needs)
    const lines = body.split("\n")
    const start = lines.indexOf("<!-- deploy-preview:start -->")
    expect(lines.slice(start - 2, start)).toEqual(["---", ""])
  })

  it.each([
    ["exits non-zero", 'printf \'{"message":"Server Error"}\'; exit 1'],
    ["answers an error with exit 0", 'printf \'{"message":"Server Error"}\''],
    ["answers nothing", "exit 0"],
  ])("fails without writing the description when the read %s", (_, answer) => {
    const gh = `case " $* " in
  *" PATCH "*) cat > "$DIR/patched" ;;
  *) ${answer} ;;
esac`
    let bin = ""
    const run = () => {
      bin = tmp("deploy-preview-probe-")
      describeStep(
        JSON.stringify({ number: 7, body: PR_BODY }),
        gh.replace(/\$DIR/g, bin),
      )
    }
    expect(run).toThrow()
    expect(existsSync(join(bin, "patched"))).toBe(false)
  })

  it("carries nothing the PR loop or the @claude responder acts on", () => {
    expect(section(HEAD)).not.toContain("<!-- pr-loop ")
    expect(section(HEAD)).not.toMatch(/@claude|claude\.ai\/code|\[ \]/i)
  })

  it("builds on Netlify, not on a billed runner", () => {
    const uses = job.steps.filter(s => s.uses)
    expect(uses).toEqual([])
    expect(JSON.stringify(job.steps)).not.toContain("npm ")
  })
})
