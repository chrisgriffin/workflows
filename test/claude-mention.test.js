/**
 * @jest-environment node
 *
 * `_reusable-claude-mention.yml` — the hook every repo's claude-mention.yml
 * stub calls. One copy of the guard lives here, not in any stub (build.md
 * § Reusable workflows item 5 in the operator); this suite is what makes
 * that safe. The responder it dispatches to (mention.yml in chrisgriffin/ops)
 * pins its own half there, including the ⏳ text both sides agree on.
 */
const { readFileSync, writeFileSync, mkdtempSync, chmodSync } = require("fs")
const { spawnSync } = require("child_process")
const { join } = require("path")
const os = require("os")
const yaml = require("js-yaml")

const WORKFLOW = join(
  __dirname,
  "..",
  ".github",
  "workflows",
  "_reusable-claude-mention.yml",
)
const text = readFileSync(WORKFLOW, "utf8")
const doc = yaml.load(text)
const step = name => text.split(`- name: ${name}`)[1].split("- name:")[0]

const jobsSection = text.split(/\njobs:\n/)[1]
// Sliced to just the `dispatch:` job, not the whole `jobs:` section — a
// second job added later must not be able to satisfy these on its own behalf.
const afterDispatch = jobsSection.split(/^ {2}dispatch:$/m)[1]
const nextJobIdx = afterDispatch.search(/^ {2}[\w-]+:$/m)
const jobBody =
  nextJobIdx === -1 ? afterDispatch : afterDispatch.slice(0, nextJobIdx)
const guard = jobBody.split("\n    steps:")[0]

describe("the dispatch job's guard", () => {
  it("found the dispatch job", () => {
    expect(jobsSection).toMatch(/^ {2}dispatch:$/m)
    expect(jobBody.length).toBeGreaterThan(0)
  })

  it("is job-level, before steps run", () => {
    const ifIdx = jobBody.indexOf("\n    if: ")
    const stepsIdx = jobBody.indexOf("\n    steps:")
    expect(ifIdx).toBeGreaterThan(-1)
    expect(ifIdx).toBeLessThan(stepsIdx)
  })

  it("ignores bot-authored events and cgio-agent, whose replies would loop (ops#155), except an issue cgio-agent opens, which is groomed", () => {
    expect(guard).toContain("github.event.sender.type != 'Bot'")
    expect(guard).toContain("github.event.sender.login != 'cgio-agent'")
  })

  // A Claude session writing for Chris posts as cgio-agent. Its comment is
  // let through on `@claude` with no machine marker; the operator's own
  // comments all carry one, which is what keeps the responder from waking
  // itself.
  it("lets a cgio-agent comment or review through on @claude with no machine marker", () => {
    expect(guard).toContain(
      "(github.event_name != 'issues' && contains(github.event.comment.body || github.event.review.body, '@claude') && !contains(github.event.comment.body || github.event.review.body, '<!--'))",
    )
  })

  // The caller may be public: a stranger's `@claude` must not post a
  // placeholder or start a run on the operator.
  it("admits only the repo's owner, a member or a collaborator, whichever payload carries the association", () => {
    expect(guard).toContain(
      `contains(fromJSON('["OWNER","MEMBER","COLLABORATOR"]'), github.event.comment.author_association || github.event.review.author_association || github.event.issue.author_association)`,
    )
  })

  it("proceeds on an @claude mention, every event kind", () => {
    for (const body of [
      "github.event.comment.body",
      "github.event.review.body",
      "github.event.issue.body",
      "github.event.issue.title",
    ]) {
      expect(guard).toContain(`contains(${body}, '@claude')`)
    }
  })

  it("also proceeds on an owner comment or review, minus empty ones and slash commands (ops#1202)", () => {
    for (const k of ["comment", "review"]) {
      expect(guard).toContain(
        `github.event.${k}.author_association == 'OWNER' && github.event.${k}.body != '' && !startsWith(github.event.${k}.body, '/')`,
      )
    }
  })
})

describe("the detect step", () => {
  const detect = step(
    "Detect a real @claude mention, an owner comment or an opened issue",
  )

  it("repeats the association gate where a reviewer can read it", () => {
    expect(detect).toContain(
      "const allowed = ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(author)",
    )
    expect(detect).toContain(
      "? allowed && e !== 'issues' && !machine && isRealMention(unquoted)",
    )
    expect(detect).toContain(": allowed && (isRealMention(text) || owner)")
  })

  it("grooms every opened issue, cgio-agent's included, and never replies to an issue unless mentioned", () => {
    expect(detect).toContain(
      "allowed && e === 'issues' && context.payload.action === 'opened'",
    )
    expect(detect).toContain("e !== 'issues'")
    expect(guard).toContain(
      "(github.event.sender.login != 'cgio-agent' || (github.event_name == 'issues' && github.event.action == 'opened') || ",
    )
  })

  it("dispatches groom-on-open.yml with identifiers only, once, after the detect", () => {
    const groom = doc.jobs.dispatch.steps.find(
      s => s.name === "Dispatch the groom",
    )
    expect(groom.if).toBe(
      "${{ !cancelled() && steps.detect.outputs.groom == 'true' }}",
    )
    expect(groom.run).toMatch(
      /gh workflow run groom-on-open\.yml \\\n\s+--repo chrisgriffin\/ops \\\n\s+--ref develop/,
    )
    expect(groom.run).toContain('-f issue="$ISSUE"')
    expect(groom.run).not.toContain("${{")
  })

  it("logs a groom-only run as a groom, not as a skip", () => {
    expect(detect).toContain("} else if (!reply && groom) {")
    expect(detect).toContain("grooming it only")
  })

  it("skips an owner's empty review and slash commands (the PR loop gate owns /autofix)", () => {
    expect(detect).toContain("author === 'OWNER'")
    expect(detect).toContain("body !== ''")
    expect(detect).toContain("!body.startsWith('/')")
  })

  it("strips code before matching, so a quoted token is not a mention", () => {
    expect(detect).toContain(".replace(/`[^`]*`/g, '')")
    expect(detect).toContain("/(?<![\\w-])@claude(?![\\w-])/i")
  })

  // Runs the step's script on a payload and returns its outputs.
  const runDetect = async (eventName, payload) => {
    const script = doc.jobs.dispatch.steps.find(s => s.id === "detect").with
      .script
    const out = {}
    const core = { setOutput: (k, v) => (out[k] = v), info: () => {} }
    const context = { eventName, payload }
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor
    await new AsyncFunction("context", "core", script)(context, core)
    return out
  }
  const comment = (login, association, body) => ({
    sender: { login },
    comment: { author_association: association, body },
    issue: { number: 1 },
  })

  it("answers a cgio-agent comment that mentions @claude", async () => {
    const out = await runDetect(
      "issue_comment",
      comment(
        "cgio-agent",
        "COLLABORATOR",
        "@claude two questions before I merge",
      ),
    )
    expect(out.reply).toBe("true")
  })

  it("answers a cgio-agent review that mentions @claude", async () => {
    const out = await runDetect("pull_request_review", {
      sender: { login: "cgio-agent" },
      review: {
        author_association: "COLLABORATOR",
        body: "@claude why this file?",
      },
      pull_request: { number: 1 },
    })
    expect(out.reply).toBe("true")
  })

  it("skips a cgio-agent comment with no mention: groom notes and build reports go out through it", async () => {
    const out = await runDetect(
      "issue_comment",
      comment("cgio-agent", "COLLABORATOR", "Groomed and marked `ready`."),
    )
    expect(out.reply).toBe("false")
  })

  it("skips a cgio-agent comment that carries a machine marker, even with @claude in it", async () => {
    for (const body of [
      "<!-- pending-reply -->\n⏳ Replying to @claude",
      "Answer to @claude <!-- reply:placeholder issue_comment 1 -->",
      "Pushed, ask @claude for more\n\n<!-- mention:push -->",
    ]) {
      const out = await runDetect(
        "issue_comment",
        comment("cgio-agent", "COLLABORATOR", body),
      )
      expect(out.reply).toBe("false")
    }
  })

  it("skips a cgio-agent comment that only quotes the token in code", async () => {
    const out = await runDetect(
      "issue_comment",
      comment("cgio-agent", "COLLABORATOR", "The hook matches `@claude`."),
    )
    expect(out.reply).toBe("false")
  })

  it("skips a cgio-agent quote-reply: a quoted @claude is not a new mention", async () => {
    const out = await runDetect(
      "issue_comment",
      comment(
        "cgio-agent",
        "COLLABORATOR",
        "> @claude why this file?\n\nIt adds the number unit.",
      ),
    )
    expect(out.reply).toBe("false")
  })

  it("skips a quoted @claude on a lazy continuation line, the whole blockquote to its blank line", async () => {
    for (const body of [
      "> Why does this file exist,\n@claude can you check?\n\nIt adds the number unit.",
      "> Why does this file exist,\r\n@claude can you check?\r\n\r\nIt adds the number unit.",
      "> > Nested,\n> still quoted\nand @claude lazily here\n\nDone.",
      "  > Indented quote\nlazy @claude",
    ]) {
      const out = await runDetect(
        "issue_comment",
        comment("cgio-agent", "COLLABORATOR", body),
      )
      expect(out.reply).toBe("false")
    }
  })

  it("answers a cgio-agent @claude after the blockquote's blank line", async () => {
    for (const body of [
      "> Why does this file exist,\nlazy line\n\n@claude can you check?",
      "> quoted\r\n\r\n@claude can you check?",
    ]) {
      const out = await runDetect(
        "issue_comment",
        comment("cgio-agent", "COLLABORATOR", body),
      )
      expect(out.reply).toBe("true")
    }
  })

  it("still counts a quoted @claude on the owner's path", async () => {
    const out = await runDetect(
      "issue_comment",
      comment("chrisgriffin", "MEMBER", "> @claude why this file?"),
    )
    expect(out.reply).toBe("true")
  })

  it("still never replies to an issue cgio-agent opens, and still grooms it", async () => {
    const out = await runDetect("issues", {
      action: "opened",
      sender: { login: "cgio-agent" },
      issue: {
        author_association: "COLLABORATOR",
        title: "t",
        body: "@claude",
      },
    })
    expect(out).toEqual({ reply: "false", groom: "true" })
  })

  it("keeps the owner's no-mention path as it was", async () => {
    const out = await runDetect(
      "issue_comment",
      comment("chrisgriffin", "OWNER", "Two questions before I merge"),
    )
    expect(out.reply).toBe("true")
  })
})

describe("the placeholder", () => {
  const post = step("Post the placeholder")
  // The responder in chrisgriffin/ops reads a placeholder as pending while
  // its body starts with this marker (ops#3211, workflows#144); the two
  // sides agree on it by this literal. A newline follows the marker, or
  // GitHub renders the line as raw text with no link.
  const PENDING = "<!-- pending-reply -->\\n⏳"

  it("is posted only on a detected reply, with the marker, and its id is dispatched", () => {
    expect(post).toContain("steps.detect.outputs.reply == 'true'")
    expect(post).toContain(`\`${PENDING} Replying to [your comment](`)
    expect(post).not.toContain("Seen, working on a reply")
    expect(post).not.toContain("\\n\\n")
    expect(post).toContain("<!-- reply:placeholder ")
    expect(text).toContain('-f placeholder_id="$PLACEHOLDER_ID"')
    expect(text).not.toContain("content: 'eyes'")
  })

  // Runs the step's script with a fake client: which call it makes, and the
  // id it dispatches.
  const runPost = async (eventName, payload) => {
    const script = doc.jobs.dispatch.steps.find(
      s => s.name === "Post the placeholder",
    ).with.script
    const calls = []
    const out = {}
    const github = {
      rest: {
        issues: {
          createComment: async a => (
            calls.push(["issue", a]),
            { data: { id: 11 } }
          ),
        },
        pulls: {
          createReplyForReviewComment: async a => (
            calls.push(["thread", a]),
            { data: { id: 22 } }
          ),
        },
      },
    }
    const context = { eventName, payload, repo: { owner: "o", repo: "r" } }
    const core = { setOutput: (k, v) => (out[k] = v) }
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor
    await new AsyncFunction("github", "context", "core", script)(
      github,
      context,
      core,
    )
    return { calls, out }
  }

  it("replies in the review thread a comment was written in, dispatched as r<id> (ops#3220)", async () => {
    const { calls, out } = await runPost("pull_request_review_comment", {
      pull_request: { number: 7 },
      comment: { id: 9, in_reply_to_id: 5, html_url: "u" },
    })
    expect(calls).toHaveLength(1)
    expect(calls[0][0]).toBe("thread")
    expect(calls[0][1]).toMatchObject({ pull_number: 7, comment_id: 5 })
    // As posted: the marker, a real newline, then the copy.
    expect(calls[0][1].body).toMatch(
      /^<!-- pending-reply -->\n⏳ Replying to \[your comment\]\(u\)\. /,
    )
    expect(calls[0][1].body).toContain(
      "<!-- reply:placeholder pull_request_review_comment 9 -->",
    )
    expect(out.id).toBe("r22")
  })

  it("replies to a thread's first comment by its own id", async () => {
    const { calls } = await runPost("pull_request_review_comment", {
      pull_request: { number: 7 },
      comment: { id: 9, html_url: "u" },
    })
    expect(calls[0][1].comment_id).toBe(9)
  })

  it.each([
    [
      "issue_comment",
      { issue: { number: 7 }, comment: { id: 9, html_url: "u" } },
    ],
    [
      "pull_request_review",
      { pull_request: { number: 7 }, review: { id: 9, html_url: "u" } },
    ],
  ])(
    "posts a %s's placeholder as a thread comment, its bare id dispatched",
    async (e, payload) => {
      const { calls, out } = await runPost(e, payload)
      expect(calls).toHaveLength(1)
      expect(calls[0][0]).toBe("issue")
      expect(calls[0][1].issue_number).toBe(7)
      expect(calls[0][1].body).toMatch(
        /^<!-- pending-reply -->\n⏳ Replying to \[your comment\]\(u\)\. /,
      )
      expect(out.id).toBe("11")
    },
  )

  it("needs both issues and pull-requests write: on a PR thread the comment 403s without the second", () => {
    expect(doc.permissions).toEqual({
      issues: "write",
      "pull-requests": "write",
    })
  })

  it("never cancels a pending run in a burst: concurrency is per event, not per thread", () => {
    expect(doc.concurrency.group).toContain(
      "github.event.comment.id || github.event.review.id",
    )
    expect(doc.concurrency["cancel-in-progress"]).toBe(false)
  })
})

describe("the dispatch to the operator", () => {
  const dispatch = doc.jobs.dispatch.steps.find(
    s => s.name === "Dispatch to the operator",
  )

  it("reads the target and every identifier from env, never interpolated into the shell (ops#1685)", () => {
    expect(dispatch.env.TARGET).toBe("${{ inputs.target }}")
    expect(dispatch.env.GH_TOKEN).toBe(
      "${{ secrets.OPS_GH_TOKEN || secrets.TARGET_TOKEN }}",
    )
    expect(dispatch.run).not.toContain("${{")
    expect(dispatch.run).toContain('-f target="$TARGET"')
  })

  it("carries identifiers only, never the comment text", () => {
    expect(dispatch.run).toMatch(
      /gh workflow run mention\.yml \\\n\s+--repo chrisgriffin\/ops \\\n\s+--ref develop/,
    )
    expect(dispatch.run).not.toMatch(/-f body=|comment\.body/)
  })

  it("fails loud, after the placeholder, when the caller has no dispatch token", () => {
    expect(dispatch.run).toContain('if [ -z "${GH_TOKEN:-}" ]')
    expect(dispatch.run).toContain("exit 1")
  })

  it("the secrets are declared by name: OPS_GH_TOKEN, and TARGET_TOKEN for the operator itself", () => {
    expect(Object.keys(doc.on.workflow_call.secrets).sort()).toEqual([
      "OPS_GH_TOKEN",
      "TARGET_TOKEN",
    ])
  })
})

// Runs the groom step's own shell with a stub `gh` on PATH, so what is
// asserted is what the step does, not what its text says.
describe("the groom dispatch", () => {
  const groom = doc.jobs.dispatch.steps.find(
    s => s.name === "Dispatch the groom",
  )
  const steps = doc.jobs.dispatch.steps.map(s => s.name)

  function run({ token, ghExit = 0, ghOut = "" }) {
    const dir = mkdtempSync(join(os.tmpdir(), "groom-"))
    const calls = join(dir, "calls")
    writeFileSync(calls, "")
    const gh = join(dir, "gh")
    writeFileSync(
      gh,
      `#!/usr/bin/env bash\necho "$*" >> "${calls}"\nprintf '%s\\n' ${JSON.stringify(ghOut)} >&2\nexit ${ghExit}\n`,
    )
    chmodSync(gh, 0o755)
    // #90 retries a 5xx; a no-op `sleep` keeps the backoff out of the test.
    writeFileSync(join(dir, "sleep"), "#!/usr/bin/env bash\nexit 0\n")
    chmodSync(join(dir, "sleep"), 0o755)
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

  it("runs after the mention dispatch even when that failed: !cancelled(), not success()", () => {
    expect(groom.if).toMatch(/^\$\{\{ !cancelled\(\) && /)
    expect(steps.indexOf("Dispatch the groom")).toBeGreaterThan(
      steps.indexOf("Dispatch to the operator"),
    )
  })

  it("with no token, fails with its own error naming the secret, and calls nothing", () => {
    const r = run({ token: "" })
    expect(r.status).toBe(1)
    expect(r.calls).toBe("")
    expect(r.out).toMatch(/^::error::OPS_GH_TOKEN is not set.*#42.*grooming/m)
  })

  it("with a token, dispatches groom-on-open.yml with the target and issue", () => {
    const r = run({ token: "t" })
    expect(r.status).toBe(0)
    expect(r.calls).toBe(
      "workflow run groom-on-open.yml --repo chrisgriffin/ops --ref develop -f target=token-atlas -f issue=42",
    )
    expect(r.out).not.toMatch(/::(warning|error)::/)
  })

  // A 404 on the workflow URL is #85's case, in groom-dispatch-access.test.js.
  it.each([
    "could not find any workflows named groom-on-open.yml",
    "workflow groom-on-open.yml not found on the default branch",
  ])("#85 a missing groom-on-open.yml fails the step too: %s", ghOut => {
    const r = run({ token: "t", ghExit: 1, ghOut })
    expect(r.status).not.toBe(0)
    expect(r.out).not.toMatch(/::warning::/)
  })

  it("a 404 on the bare repo URL (no access to the repo) fails", () => {
    const r = run({
      token: "t",
      ghExit: 1,
      ghOut:
        "HTTP 404: Not Found (https://api.github.com/repos/chrisgriffin/ops)",
    })
    expect(r.status).not.toBe(0)
    expect(r.out).not.toMatch(/::warning::/)
  })

  it("any other dispatch failure still fails the step", () => {
    const r = run({ token: "t", ghExit: 1, ghOut: "HTTP 500: Server Error" })
    expect(r.status).not.toBe(0)
    expect(r.out).not.toMatch(/::warning::/)
  })
})
