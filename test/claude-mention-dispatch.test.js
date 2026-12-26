/**
 * @jest-environment node
 *
 * #90 — `_reusable-claude-mention.yml`'s `Dispatch to the operator` step, run
 * as its own shell with a stub `gh` (and a no-op `sleep`) on PATH. One
 * transient failure on a dispatch, a GitHub
 * server error or a transport error with no HTTP status, must not drop the
 * request: it is retried, and anything else still fails the step and names
 * the error.
 */
const { readWorkflow } = require("./workflow-file")
const { runWithStubGh } = require("./stub-gh")

const { doc } = readWorkflow("_reusable-claude-mention.yml")
const step = name => doc.jobs.dispatch.steps.find(s => s.name === name)
const dispatch = step("Dispatch to the operator")

const URL =
  "https://api.github.com/repos/chrisgriffin/ops/actions/workflows/mention.yml/dispatches"
const ARGS =
  "workflow run mention.yml --repo chrisgriffin/ops --ref develop -f target=token-atlas -f kind=issue_comment -f thread=7 -f comment_id=99 -f actor=someone -f placeholder_id=123"

// `answers` is one { exit, out } per gh call; past the end, gh succeeds.
const run = answers =>
  runWithStubGh(
    dispatch.run,
    {
      GH_TOKEN: "t",
      TARGET: "token-atlas",
      PLACEHOLDER_ID: "123",
      EVENT_KIND: "issue_comment",
      THREAD: "7",
      COMMENT_ID: "99",
      ACTOR: "someone",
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
