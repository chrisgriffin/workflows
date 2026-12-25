/**
 * @jest-environment node
 *
 * #90 — `_reusable-claude-mention.yml`'s `Dispatch to the operator` and
 * `Dispatch the groom` steps, each run as its own shell with a stub `gh` (and
 * a no-op `sleep`) on PATH. One transient failure on a dispatch, a GitHub
 * server error or a transport error with no HTTP status, must not drop the
 * request: it is retried, and anything else still fails the step and names
 * the error. #189 — the claim check before the groom dispatch, its script run
 * with a fake `github` client.
 */
const { readWorkflow } = require("./workflow-file")
const { runWithStubGh } = require("./stub-gh")

const { doc } = readWorkflow("_reusable-claude-mention.yml")
const step = name => doc.jobs.dispatch.steps.find(s => s.name === name)
const dispatch = step("Dispatch to the operator")
const groom = step("Dispatch the groom")

const URL =
  "https://api.github.com/repos/chrisgriffin/ops/actions/workflows/mention.yml/dispatches"
const ARGS =
  "workflow run mention.yml --repo chrisgriffin/ops --ref develop -f target=token-atlas -f kind=issue_comment -f thread=7 -f comment_id=99 -f actor=someone -f placeholder_id=123"
const GROOM_ARGS =
  "workflow run groom-on-open.yml --repo chrisgriffin/ops --ref develop -f target=token-atlas -f issue=42"

// `answers` is one { exit, out } per gh call; past the end, gh succeeds.
const run = (answers, script = dispatch.run) =>
  runWithStubGh(
    script,
    {
      GH_TOKEN: "t",
      TARGET: "token-atlas",
      PLACEHOLDER_ID: "123",
      EVENT_KIND: "issue_comment",
      THREAD: "7",
      COMMENT_ID: "99",
      ACTOR: "someone",
      ISSUE: "42",
    },
    { answers },
  )

const err5xx = { exit: 1, out: `HTTP 500: Internal Server Error (${URL})` }
const err4xx = { exit: 1, out: `HTTP 403: Resource not accessible (${URL})` }
const errTransport = [
  ["connection reset", `Post "${URL}": read: connection reset by peer`],
  ["TLS timeout", `Post "${URL}": net/http: TLS handshake timeout`],
  ["i/o timeout", `Post "${URL}": dial tcp 140.82.112.6:443: i/o timeout`],
]

describe("#90 the mention dispatch survives one GitHub server error", () => {
  it("#90 a single 5xx is retried and the mention is still handed on", () => {
    const r = run([err5xx])
    expect(r.status).toBe(0)
    expect(r.calls).toEqual([ARGS, ARGS])
    expect(r.out).toMatch(/Dispatched mention\.yml to chrisgriffin\/ops/)
  })

  it("#90 a 4xx is not retried: the step fails and names the error", () => {
    const r = run([err4xx])
    expect(r.status).not.toBe(0)
    expect(r.calls).toEqual([ARGS])
    expect(r.out).toMatch(/^::error::.*HTTP 403/m)
  })

  it("#90 a 5xx on every attempt fails the step after a bounded number of tries, naming the error", () => {
    const r = run([err5xx, err5xx, err5xx, err5xx, err5xx])
    expect(r.status).not.toBe(0)
    expect(r.calls).toHaveLength(3)
    expect(r.out).toMatch(/^::error::.*HTTP 500/m)
  })

  it("a dispatch that succeeds first time makes one call and no error", () => {
    const r = run([])
    expect(r.status).toBe(0)
    expect(r.calls).toEqual([ARGS])
    expect(r.out).not.toMatch(/::(warning|error)::/)
  })
})

describe("#90 a transport error on the mention dispatch is retried too", () => {
  it.each(errTransport)(
    "#90 a single transport error is retried and the mention is still handed on: %s",
    (_label, out) => {
      const r = run([{ exit: 1, out }])
      expect(r.status).toBe(0)
      expect(r.calls).toEqual([ARGS, ARGS])
      expect(r.out).toMatch(/Dispatched mention\.yml to chrisgriffin\/ops/)
    },
  )

  it("#90 a transport error on every attempt fails after three tries, naming it", () => {
    const out = errTransport[0][1]
    const r = run([
      { exit: 1, out },
      { exit: 1, out },
      { exit: 1, out },
    ])
    expect(r.status).not.toBe(0)
    expect(r.calls).toHaveLength(3)
    expect(r.out).toMatch(/^::error::.*connection reset by peer/m)
  })
})

describe("#90 the groom dispatch survives one transient error", () => {
  it.each([["HTTP 500", err5xx.out], ...errTransport])(
    "#90 a single transient error on the groom dispatch is retried and the issue is still groomed: %s",
    (_label, out) => {
      const r = run([{ exit: 1, out }], groom.run)
      expect(r.status).toBe(0)
      expect(r.calls).toEqual([GROOM_ARGS, GROOM_ARGS])
      expect(r.out).toMatch(
        /Dispatched groom-on-open\.yml to chrisgriffin\/ops/,
      )
    },
  )

  it("#90 a 4xx on the groom dispatch is not retried: the step fails and names it", () => {
    const r = run([err4xx], groom.run)
    expect(r.status).not.toBe(0)
    expect(r.calls).toEqual([GROOM_ARGS])
    expect(r.out).toMatch(/^::error::.*HTTP 403/m)
  })

  it("#90 a 5xx on every groom attempt fails after three tries, naming it", () => {
    const r = run([err5xx, err5xx, err5xx, err5xx], groom.run)
    expect(r.status).not.toBe(0)
    expect(r.calls).toHaveLength(3)
    expect(r.out).toMatch(/^::error::.*HTTP 500/m)
  })

  it("#85 a missing groom-on-open.yml (no HTTP status, no transport error) is not retried", () => {
    const r = run(
      [
        {
          exit: 1,
          out: "could not find any workflows named groom-on-open.yml",
        },
      ],
      groom.run,
    )
    expect(r.status).not.toBe(0)
    expect(r.calls).toEqual([GROOM_ARGS])
  })
})

// #189: a session claims the issue it files within a second, so the hook
// reads the issue again just before it sends a groom.
describe("#189 no groom is sent for an issue already claimed", () => {
  const check = step("Check the issue still waits for a groom")
  const runCheck = async get => {
    const out = {}
    const said = []
    const core = {
      setOutput: (k, v) => (out[k] = v),
      info: s => said.push(s),
      warning: s => said.push(s),
    }
    const context = {
      repo: { owner: "chrisgriffin", repo: "token-atlas" },
      payload: { issue: { number: 42 } },
    }
    const github = { rest: { issues: { get } } }
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor
    await new AsyncFunction("context", "core", "github", check.with.script)(
      context,
      core,
      github,
    )
    return { held: out.held, said: said.join("\n") }
  }
  const issue = (over = {}) =>
    jest.fn(async () => ({ data: { state: "open", assignees: [], ...over } }))

  it("claimed by nobody: the groom is sent, read from the issue as it is now", async () => {
    const get = issue()
    expect((await runCheck(get)).held).toBe("false")
    expect(get).toHaveBeenCalledWith({
      owner: "chrisgriffin",
      repo: "token-atlas",
      issue_number: 42,
    })
  })

  it("claimed by someone the loop does not know: the groom is sent", async () => {
    const r = await runCheck(issue({ assignees: [{ login: "octocat" }] }))
    expect(r.held).toBe("false")
  })

  it.each([
    ["cgio-agent", { assignees: [{ login: "cgio-agent" }] }, /cgio-agent/],
    ["the owner", { assignees: [{ login: "chrisgriffin" }] }, /chrisgriffin/],
    ["nobody, but closed", { state: "closed" }, /closed/],
  ])("claimed by %s: no groom, and the log says why", async (_l, over, why) => {
    const r = await runCheck(issue(over))
    expect(r.held).toBe("true")
    expect(r.said).toMatch(why)
  })

  it("claimed or not, an issue that cannot be read is sent: the groom checks again", async () => {
    const r = await runCheck(async () => {
      throw new Error("HTTP 502")
    })
    expect(r.held).toBe("false")
    expect(r.said).toMatch(/HTTP 502/)
  })

  it("only an issue the check found claimed is held back, a failed check never", () => {
    expect(check.id).toBe("free")
    // A read that hangs ends the step, not the job, so the groom is still sent.
    expect(check["timeout-minutes"]).toBe(1)
    expect(check.if).toBe(
      "${{ !cancelled() && steps.detect.outputs.groom == 'true' }}",
    )
    expect(groom.if).toBe(
      "${{ !cancelled() && steps.detect.outputs.groom == 'true' && steps.free.outputs.held != 'true' }}",
    )
    const names = doc.jobs.dispatch.steps.map(s => s.name)
    expect(names.indexOf(check.name)).toBe(names.indexOf(groom.name) - 1)
  })
})
