/**
 * @jest-environment node
 *
 * Every `_reusable-*.yml` here is a `workflow_call` body some repo's thin
 * stub calls (chrisgriffin/ops#439; moved here in ops#1683 so a public repo
 * can call it). Pinned here: each body's interface, the shape of the PR loop
 * gate, that no workflow or action here dispatches a sweep by type, this
 * repo's own stubs, and the rules every
 * file in `.github/` follows (a timeout on every job, a full commit SHA on
 * every GitHub-owned action). What a body's shell does is pinned beside it in
 * the other suites.
 */
const {
  chmodSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} = require("fs")
const { spawnSync } = require("child_process")
const { tmpdir } = require("os")
const { join } = require("path")
const yaml = require("js-yaml")

const ROOT = join(__dirname, "..")
const WORKFLOWS = join(ROOT, ".github", "workflows")
const ACTIONS = join(ROOT, ".github", "actions")
const read = name => readFileSync(join(WORKFLOWS, name), "utf8")
const load = name => yaml.load(read(name))
const action = name =>
  yaml.load(readFileSync(join(ACTIONS, name, "action.yml"), "utf8"))

/**
 * A GitHub Actions `if:` expression, evaluated against an event as GitHub
 * would: the operators, literals and functions the gate's conditions use
 * (`!`, `==`, `!=`, `&&`, `||`, parentheses, `contains`, `startsWith`),
 * string comparison case-insensitive, `&&` and `||` yielding an operand.
 * Anything else throws, so a condition this cannot read fails its test.
 */
function evaluate(expr, github) {
  const tokens = expr.match(
    /\s*('(?:[^']|'')*'|&&|\|\||==|!=|!|\(|\)|,|[A-Za-z_][\w.\-[\]]*|\d+)/gy,
  )
  if (tokens.join("").replace(/\s+/g, "") !== expr.replace(/\s+/g, ""))
    throw new Error(`cannot tokenize: ${expr}`)
  const ts = tokens.map(t => t.trim())
  let i = 0
  const peek = () => ts[i]
  const take = want => {
    if (want && ts[i] !== want) throw new Error(`want ${want} at ${ts[i]}`)
    return ts[i++]
  }
  const fold = v => (typeof v === "string" ? v.toLowerCase() : v)
  const truthy = v =>
    !(v === null || v === undefined || v === false || v === 0 || v === "")
  const path = ref =>
    ref
      .replace(/\[(\d+)\]/g, ".$1")
      .split(".")
      .slice(1)
      .reduce((o, k) => (o == null ? undefined : o[k]), github)
  const LITERALS = { true: true, false: false, null: null }
  const FNS = {
    contains: (a, b) =>
      String(a ?? "")
        .toLowerCase()
        .includes(String(b).toLowerCase()),
    startsWith: (a, b) =>
      String(a ?? "")
        .toLowerCase()
        .startsWith(String(b).toLowerCase()),
  }
  function primary() {
    const t = take()
    if (t === "!") return !truthy(primary())
    if (t === "(") {
      const v = or()
      take(")")
      return v
    }
    if (t.startsWith("'")) return t.slice(1, -1).replace(/''/g, "'")
    if (/^\d+$/.test(t)) return Number(t)
    if (peek() === "(") {
      if (!FNS[t]) throw new Error(`unknown function ${t}`)
      take("(")
      const a = or()
      take(",")
      const b = or()
      take(")")
      return FNS[t](a, b)
    }
    if (t in LITERALS) return LITERALS[t]
    if (!t.startsWith("github.")) throw new Error(`unknown name ${t}`)
    return path(t)
  }
  function compare() {
    const l = primary()
    if (peek() === "==" || peek() === "!=") {
      const op = take()
      const r = primary()
      const same = fold(l ?? null) === fold(r ?? null)
      return op === "==" ? same : !same
    }
    return l
  }
  function and() {
    let v = compare()
    while (peek() === "&&") {
      take()
      const r = compare()
      v = truthy(v) ? r : v
    }
    return v
  }
  function or() {
    let v = and()
    while (peek() === "||") {
      take()
      const r = and()
      v = truthy(v) ? v : r
    }
    return v
  }
  const v = or()
  if (i !== ts.length) throw new Error(`trailing ${ts.slice(i).join(" ")}`)
  return truthy(v)
}

/** A comment event on PR or issue `number`, as the stub and body see it. */
const commentEvent = (action, body, { pr = true, owner = false } = {}) => ({
  event_name: "issue_comment",
  event: {
    action,
    issue: { number: 78, ...(pr ? { pull_request: { url: "u" } } : {}) },
    comment: { body, author_association: owner ? "OWNER" : "NONE" },
  },
})
const RUN = '<!-- pr-run {"routine":"evaluator","head":"abc"} -->'
const ANSWERED = `${RUN}\n<!-- pr-answer {"head":"abc","findings":[]} -->\nPass.`

const BODIES = [
  "_reusable-claude-mention.yml",
  "_reusable-create-github-release.yml",
  "_reusable-evaluator-gate.yml",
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
  test.each(BODIES)("%s declares its secrets by name", name => {
    const secrets = load(name).on.workflow_call.secrets
    expect(Object.keys(secrets || {}).length).toBeGreaterThan(0)
    for (const [key, spec] of Object.entries(secrets)) {
      expect(key).toMatch(/^[A-Z_]+$/)
      expect(typeof spec.description).toBe("string")
    }
  })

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

// ops#1164, ops#3015 part 5 — the gate runs on five events and no other: a
// PR event, a dispatch naming the PR (a Routine's answer, the clock), a
// finished CI run, the owner's `/autofix`, and a push to the PRs' base.
describe("_reusable-evaluator-gate.yml — the gate's five events", () => {
  const gate = load("_reusable-evaluator-gate.yml")
  const cond = gate.jobs.gate.if
  const resolve = gate.jobs.gate.steps.find(s => s.id === "prs")

  /**
   * Run the resolve step's shell with these env values and a stub `gh` that
   * answers a PR read with `draft` (or fails with `ghExit`).
   */
  function resolveFor(env, { draft = "false", ghExit = 0 } = {}) {
    const dir = mkdtempSync(join(tmpdir(), "gate-prs-"))
    const out = join(dir, "out")
    const calls = join(dir, "calls")
    writeFileSync(out, "")
    writeFileSync(calls, "")
    writeFileSync(
      join(dir, "gh"),
      `#!/usr/bin/env bash
echo "$*" >> "${calls}"
[ ${ghExit} = 0 ] || exit ${ghExit}
echo ${draft}
`,
    )
    chmodSync(join(dir, "gh"), 0o755)
    const r = spawnSync("bash", ["-e", "-c", resolve.run], {
      env: {
        PATH: `${dir}:${process.env.PATH}`,
        GITHUB_OUTPUT: out,
        REPO: "chrisgriffin/token-atlas",
        ...env,
      },
      encoding: "utf8",
    })
    return {
      code: r.status,
      out: r.stdout + r.stderr,
      prs: readFileSync(out, "utf8").trim(),
      calls: readFileSync(calls, "utf8").trim(),
    }
  }

  it("is two jobs: the gate, and the fan-out after a push or a finished run naming several PRs", () => {
    expect(Object.keys(gate.jobs)).toEqual(["gate", "fan-out"])
    expect(gate.jobs["fan-out"].if).toBe(
      "github.event_name == 'push' || (github.event_name == 'workflow_run' && github.event.workflow_run.pull_requests[1] && !startsWith(github.event.workflow_run.head_branch, 'release/'))",
    )
  })

  it("acts on exactly the four PR-naming events", () => {
    const events = [...cond.matchAll(/github\.event_name == '([a-z_]+)'/g)].map(
      m => m[1],
    )
    expect(events).toEqual([
      "pull_request",
      "workflow_dispatch",
      "workflow_run",
      "issue_comment",
    ])
    expect(cond).not.toContain("<!-- pr-loop ")
    expect(cond).not.toContain("sender.login")
  })

  it("skips a draft's pull_request events but converted_to_draft, and only those (workflows#48)", () => {
    // converted_to_draft runs the gate's draft branch, which sets the
    // status to pending (ops#1579).
    expect(cond).toMatch(
      /github\.event_name == 'pull_request' &&\s*\(github\.event\.pull_request\.draft == false \|\|\s*github\.event\.action == 'converted_to_draft'\)/,
    )
    expect(cond.match(/draft == false/g)).toHaveLength(1)
    expect(cond.match(/converted_to_draft/g)).toHaveLength(1)
  })

  it("a pull request runs it only from a branch of the same repo, never a release head", () => {
    expect(cond).toMatch(
      /github\.event\.pull_request\.head\.repo\.full_name == github\.repository &&\s*!startsWith\(github\.event\.pull_request\.head\.ref, 'release\/'\)/,
    )
  })

  it("a finished CI run runs it only for a run that names exactly one PR, never a release head", () => {
    // A run naming several goes to the fan-out, one dispatch per PR, so no
    // run gates two PRs in one PR's concurrency group (workflows#42).
    expect(cond).toMatch(
      /github\.event_name == 'workflow_run' &&\s*github\.event\.workflow_run\.pull_requests\[0\] &&\s*!github\.event\.workflow_run\.pull_requests\[1\] &&\s*!startsWith\(github\.event\.workflow_run\.head_branch, 'release\/'\)/,
    )
  })

  it("a comment runs it only for the owner's /autofix on a PR, never on an issue", () => {
    const clause = cond.slice(
      cond.indexOf("github.event_name == 'issue_comment'"),
    )
    expect(clause).toContain("github.event.issue.pull_request &&")
    expect(clause).toContain("github.event.action == 'created' &&")
    expect(clause).toContain(
      "github.event.comment.author_association == 'OWNER'",
    )
    expect(clause).toContain(
      "startsWith(github.event.comment.body, '/autofix')",
    )
    expect(clause).toContain(
      "!startsWith(github.event.comment.body, '/autofix:')",
    )
  })

  // The Routine's dispatch of the gate is refused, so an answer waited for
  // the 20-minute clock; its edit of the run comment starts the gate now.
  describe("an answered run", () => {
    it.each([
      [
        "the owner's /autofix on a PR",
        commentEvent("created", "/autofix", { owner: true }),
        true,
      ],
      [
        "an /autofix:… reply",
        commentEvent("created", "/autofix: no", { owner: true }),
        false,
      ],
      ["someone else's /autofix", commentEvent("created", "/autofix"), false],
      [
        "an /autofix on an issue",
        commentEvent("created", "/autofix", { owner: true, pr: false }),
        false,
      ],
      [
        "the edit that writes an answer into a run comment",
        commentEvent("edited", ANSWERED),
        true,
      ],
      [
        "a run comment edited before its answer",
        commentEvent("edited", `${RUN}\nEvaluator asked …`),
        false,
      ],
      [
        "an answered run on an issue",
        commentEvent("edited", ANSWERED, { pr: false }),
        false,
      ],
      ["any other comment edit", commentEvent("edited", "typo fixed"), false],
      [
        "an answer posted as a new comment",
        commentEvent("created", ANSWERED),
        false,
      ],
      ["a deleted answered run", commentEvent("deleted", ANSWERED), false],
    ])("%s: the gate job runs is %s", (_, github, runs) => {
      expect(evaluate(cond, github)).toBe(runs)
    })

    it("the other events still read as before", () => {
      const pr = draft => ({
        event_name: "pull_request",
        repository: "o/r",
        event: {
          action: "synchronize",
          pull_request: {
            draft,
            head: { ref: "7-x", repo: { full_name: "o/r" } },
          },
        },
      })
      expect(evaluate(cond, pr(false))).toBe(true)
      expect(evaluate(cond, pr(true))).toBe(false)
      expect(
        evaluate(cond, {
          event_name: "workflow_dispatch",
          event: { inputs: { pr: "9" } },
        }),
      ).toBe(true)
      expect(evaluate(cond, { event_name: "push", event: {} })).toBe(false)
    })

    it("decides that PR: the edit's PR number is the run's one PR, in its own group", () => {
      const r = resolveFor({ EVENT: "issue_comment", ISSUE_NUMBER: "78" })
      expect(r.code).toBe(0)
      expect(r.prs).toBe("prs=78")
      expect(r.calls).toBe("")
      expect(gate.jobs.gate.concurrency.group).toContain(
        "github.event.issue.number",
      )
      const env = resolve.env
      expect(env.EVENT).toBe("${{ github.event_name }}")
      expect(env.ISSUE_NUMBER).toBe("${{ github.event.issue.number }}")
    })
  })

  it("an /autofix on an issue resolves no PR either, so nothing is gated", () => {
    // The job's `if` keeps it out; the step would refuse it too.
    const r = resolveFor({ EVENT: "issues", ISSUE_NUMBER: "7" })
    expect(r.code).toBe(1)
    expect(r.prs).toBe("")
  })

  it.each([
    ["pull_request", { PR_NUMBER: "12" }, "12"],
    ["workflow_dispatch", { DISPATCH_PR: "34" }, "34"],
    ["workflow_run", { RUN_PRS: "5" }, "5"],
    ["issue_comment", { ISSUE_NUMBER: "78" }, "78"],
  ])("resolves a %s event's PR into GATE_PRS", (event, env, prs) => {
    const r = resolveFor({ EVENT: event, ...env })
    expect(r.code).toBe(0)
    expect(r.prs).toBe(`prs=${prs}`)
  })

  // workflows#42: the concurrency group keys on the one PR, so a run must
  // gate exactly that one. "12 34" would gate both in group `…-12 34`.
  it.each([
    ["12; rm -rf /"],
    ["0"],
    ["012"],
    ["abc"],
    [""],
    ["12 34"],
    ["12,34"],
    ["12\n34"],
    [" 12"],
    ["12 "],
    ["+12"],
  ])("refuses a dispatch whose pr is not one PR number: %j", pr => {
    const r = resolveFor({ EVENT: "workflow_dispatch", DISPATCH_PR: pr })
    expect(r.code).toBe(1)
    expect(r.out).toMatch(/::error::/)
    expect(r.prs).toBe("")
  })

  it("refuses a finished run that names several PRs (the fan-out gates them)", () => {
    const r = resolveFor({ EVENT: "workflow_run", RUN_PRS: "5 6" })
    expect(r.code).toBe(1)
    expect(r.prs).toBe("")
  })

  // workflows#48: `build` completes on every push to a draft, and the
  // finished-run event carries no draft flag, so the step reads the PR.
  it("a finished run of a draft gates nothing and passes: a parked draft spends nothing", () => {
    const r = resolveFor(
      { EVENT: "workflow_run", RUN_PRS: "5" },
      { draft: "true" },
    )
    expect(r.code).toBe(0)
    expect(r.calls).toBe(
      "api repos/chrisgriffin/token-atlas/pulls/5 --jq .draft",
    )
    expect(r.prs).toBe("prs=")
    expect(r.out).toContain("#5 is a draft")
  })

  it("a finished run whose PR cannot be read fails rather than gating it blind", () => {
    const r = resolveFor({ EVENT: "workflow_run", RUN_PRS: "5" }, { ghExit: 1 })
    expect(r.code).toBe(1)
    expect(r.out).toContain("::error::Could not read #5.")
    expect(r.prs).toBe("")
  })

  it("only a finished run reads the PR: its other events name a PR whose draft state the job's `if` already checked", () => {
    for (const [event, env] of [
      ["pull_request", { PR_NUMBER: "12" }],
      ["workflow_dispatch", { DISPATCH_PR: "34" }],
      ["issue_comment", { ISSUE_NUMBER: "78" }],
    ])
      expect(resolveFor({ EVENT: event, ...env }).calls).toBe("")
  })

  it("runs the gate only when the step resolved a PR", () => {
    for (const step of gate.jobs.gate.steps.slice(1))
      expect(step.if).toMatch(/^steps\.prs\.outputs\.prs != ''/)
  })

  // chrisgriffin/ops#3094: the loop shared cgio-agent's hourly limit with
  // every session and ran it dry. A caller that passes the loop App's two
  // secrets gets its installation token, from a pinned action, as both the
  // token that reads the script and the fleet token; one that does not is
  // warned and runs on its PATs until its stub is re-synced.
  it("mints the loop App's token when the caller passes the App, and warns when it does not", () => {
    const [, mint, warn] = gate.jobs.gate.steps
    expect(gate.on.workflow_call.secrets.LOOP_APP_ID.required).toBe(false)
    expect(gate.on.workflow_call.secrets.LOOP_APP_PRIVATE_KEY.required).toBe(
      false,
    )
    expect(gate.jobs.gate.env).toEqual({
      LOOP_APP_ID: "${{ secrets.LOOP_APP_ID }}",
    })
    expect(mint.id).toBe("app")
    expect(mint.if).toBe("steps.prs.outputs.prs != '' && env.LOOP_APP_ID != ''")
    expect(mint.uses).toMatch(/^actions\/create-github-app-token@[0-9a-f]{40}$/)
    expect(mint.with).toEqual({
      "app-id": "${{ secrets.LOOP_APP_ID }}",
      "private-key": "${{ secrets.LOOP_APP_PRIVATE_KEY }}",
      owner: "${{ github.repository_owner }}",
    })
    expect(warn.if).toBe("steps.prs.outputs.prs != '' && env.LOOP_APP_ID == ''")
    expect(warn.run).toMatch(/^echo "::warning::.*LOOP_APP_ID/)
  })

  it("reads every event field as env, never interpolated into the shell", () => {
    expect(resolve.run).not.toMatch(/\$\{\{/)
    expect(resolve.env).toEqual({
      GH_TOKEN: "${{ github.token }}",
      REPO: "${{ github.repository }}",
      EVENT: "${{ github.event_name }}",
      PR_NUMBER: "${{ github.event.pull_request.number }}",
      DISPATCH_PR: "${{ github.event.inputs.pr }}",
      RUN_PRS:
        "${{ join(github.event.workflow_run.pull_requests.*.number, ' ') }}",
      ISSUE_NUMBER: "${{ github.event.issue.number }}",
    })
  })

  it("runs the pr-loop-gate action at develop with the resolved PRs, both fire tokens, the token that reads the script, and the user token that resolves a thread", () => {
    const steps = gate.jobs.gate.steps
    expect(steps).toHaveLength(4)
    expect(steps[3].uses).toBe(
      "chrisgriffin/workflows/.github/actions/pr-loop-gate@develop",
    )
    expect(steps[3].with).toEqual({
      "github-token": "${{ github.token }}",
      "evaluator-fire-token": "${{ secrets.EVALUATOR_FIRE_TOKEN }}",
      "autofix-fire-token": "${{ secrets.AUTOFIX_FIRE_TOKEN }}",
      // The loop App's token first (chrisgriffin/ops#3094). Without it, only
      // ops reads the script with TARGET_TOKEN: a target missing
      // OPS_GH_TOKEN gets the red job that names it.
      "ops-token":
        "${{ steps.app.outputs.token || secrets.OPS_GH_TOKEN || (github.repository == 'chrisgriffin/ops' && secrets.TARGET_TOKEN || '') }}",
      // ops#1919: a user token, or now the App's, resolves a review thread.
      "target-token": "${{ steps.app.outputs.token || secrets.TARGET_TOKEN }}",
      prs: "${{ steps.prs.outputs.prs }}",
    })
  })

  // workflows#42 — two runs for one PR seconds apart both read a thread
  // before either replied, and both replied. One group per caller repo and
  // PR, whichever event named it: the second run waits. Never cancel in
  // progress. workflows#66: `queue: max`, or a third event cancels the
  // waiting run.
  it("runs one gate per PR at a time, queueing every next run rather than cancelling (workflows#42, workflows#66)", () => {
    expect(gate.jobs.gate.concurrency).toEqual({
      group:
        "evaluator-gate-${{ github.repository }}-${{ github.event.pull_request.number || github.event.inputs.pr || github.event.issue.number || github.event.workflow_run.pull_requests[0].number }}",
      "cancel-in-progress": false,
      queue: "max",
    })
    expect(gate.concurrency).toBeUndefined()
  })

  it("no draft toggle, no label, no Slack; the user token reaches only the gate's target-token input", () => {
    const text = read("_reusable-evaluator-gate.yml")
    expect(text).not.toMatch(
      /convertPullRequestToDraft|markPullRequestReadyForReview/,
    )
    // The owner's RELEASE_PR_TOKEN never reaches the gate (workflows#21).
    expect(text).not.toMatch(/SLACK_|RELEASE_PR_TOKEN|labels\/autofix/)
    // ops's TARGET_TOKEN stands in for both: once in ops-token, once in
    // target-token, and nowhere else.
    expect(text.match(/secrets\.TARGET_TOKEN\b/g) || []).toHaveLength(2)
    expect(FILES).not.toContain("_reusable-evaluator-autofix.yml")
  })

  it("each job grants exactly what it writes, and nothing is granted workflow-wide", () => {
    expect(gate.permissions).toBeUndefined()
    // The gate reads each PR's check runs (chrisgriffin/ops#3080).
    expect(gate.jobs.gate.permissions).toEqual({
      checks: "read",
      contents: "read",
      issues: "write",
      "pull-requests": "write",
      statuses: "write",
    })
    expect(gate.jobs["fan-out"].permissions).toEqual({
      actions: "write",
      "pull-requests": "read",
    })
  })

  // A push names no PR: each open, ready, same-repo PR on the pushed base
  // gets a dispatch of the caller's own stub at its default branch, so it
  // is gated in its own group. Run with a stub `gh` on PATH.
  describe("the fan-out after a push or a finished run naming several PRs", () => {
    const step = gate.jobs["fan-out"].steps[0]

    function fanOut({
      prs = "3\n9",
      runExit = 0,
      event = "push",
      runPrs = "",
      apiExit = 0,
    } = {}) {
      const dir = mkdtempSync(join(tmpdir(), "gate-fan-out-"))
      const calls = join(dir, "calls")
      writeFileSync(calls, "")
      writeFileSync(
        join(dir, "gh"),
        `#!/usr/bin/env bash
echo "$*" >> "${calls}"
if [ "$1" = api ] && [ "$2" = --paginate ]; then printf '${prs}'; exit 0; fi
if [ "$1" = api ]; then
  [ ${apiExit} = 0 ] || exit ${apiExit}
  # A single PR read: the stub's drafts are the ones in DRAFTS.
  n="\${2##*/}"
  case " $DRAFTS " in *" $n "*) ;; *) echo "$n" ;; esac
  exit 0
fi
exit ${runExit}
`,
      )
      chmodSync(join(dir, "gh"), 0o755)
      const r = spawnSync("bash", ["-e", "-c", step.run], {
        env: {
          PATH: `${dir}:${process.env.PATH}`,
          DRAFTS: "6",
          EVENT: event,
          RUN_PRS: runPrs,
          REPO: "chrisgriffin/token-atlas",
          BASE: "develop",
          DEFAULT_BRANCH: "develop",
          WORKFLOW_REF:
            "chrisgriffin/token-atlas/.github/workflows/evaluator-gate.yml@refs/heads/develop",
        },
        encoding: "utf8",
      })
      return {
        code: r.status,
        out: r.stdout + r.stderr,
        calls: readFileSync(calls, "utf8").trim().split("\n"),
      }
    }

    it("lists the open PRs on the pushed base, leaving out drafts, forks and release heads", () => {
      const [list] = fanOut().calls
      expect(list).toMatch(
        /^api --paginate repos\/chrisgriffin\/token-atlas\/pulls\?state=open&base=develop&per_page=100 --jq /,
      )
      expect(list).toContain("select(.draft | not)")
      expect(list).toContain(
        "select(.head.repo.full_name == .base.repo.full_name)",
      )
      expect(list).toContain('select(.head.ref | startswith("release/") | not)')
    })

    it("dispatches the caller's own stub once per PR, at the default branch", () => {
      const r = fanOut()
      expect(r.code).toBe(0)
      expect(r.calls.slice(1)).toEqual([
        "workflow run evaluator-gate.yml --repo chrisgriffin/token-atlas --ref develop -f pr=3",
        "workflow run evaluator-gate.yml --repo chrisgriffin/token-atlas --ref develop -f pr=9",
      ])
    })

    it("with no open PR, dispatches nothing and passes", () => {
      const r = fanOut({ prs: "" })
      expect(r.code).toBe(0)
      expect(r.calls).toHaveLength(1)
      expect(r.out).toContain("No open PR on develop.")
    })

    it("a refused dispatch still tries every other PR, then fails the job", () => {
      const r = fanOut({ runExit: 1 })
      expect(r.code).toBe(1)
      expect(r.calls).toHaveLength(3)
      expect(r.out.match(/::error::Could not start the gate/g)).toHaveLength(2)
    })

    it("a finished run naming several PRs dispatches each one that is not a draft (workflows#42, workflows#48)", () => {
      const r = fanOut({ event: "workflow_run", runPrs: "5 6 7" })
      expect(r.code).toBe(0)
      expect(r.calls).toEqual([
        `api repos/chrisgriffin/token-atlas/pulls/5 --jq select(.draft | not) | select(.head.repo.full_name == .base.repo.full_name) | select(.head.ref | startswith("release/") | not) | .number`,
        `api repos/chrisgriffin/token-atlas/pulls/6 --jq select(.draft | not) | select(.head.repo.full_name == .base.repo.full_name) | select(.head.ref | startswith("release/") | not) | .number`,
        `api repos/chrisgriffin/token-atlas/pulls/7 --jq select(.draft | not) | select(.head.repo.full_name == .base.repo.full_name) | select(.head.ref | startswith("release/") | not) | .number`,
        "workflow run evaluator-gate.yml --repo chrisgriffin/token-atlas --ref develop -f pr=5",
        "workflow run evaluator-gate.yml --repo chrisgriffin/token-atlas --ref develop -f pr=7",
      ])
    })

    it("a finished run whose PRs are all drafts dispatches nothing and passes", () => {
      const r = fanOut({ event: "workflow_run", runPrs: "6" })
      expect(r.code).toBe(0)
      expect(r.calls).toHaveLength(1)
      expect(r.out).toContain("No open PR on the finished run.")
    })

    it("a PR of a finished run that cannot be read fails the job, after dispatching the rest", () => {
      const r = fanOut({ event: "workflow_run", runPrs: "5 7", apiExit: 1 })
      expect(r.code).toBe(1)
      expect(r.out.match(/::error::Could not read #/g)).toHaveLength(2)
      expect(r.calls.filter(c => c.startsWith("workflow run"))).toEqual([])
    })

    it("dispatches with the Actions token and reads the event as env", () => {
      expect(step.run).not.toMatch(/\$\{\{/)
      expect(step.env).toEqual({
        GH_TOKEN: "${{ github.token }}",
        REPO: "${{ github.repository }}",
        EVENT: "${{ github.event_name }}",
        RUN_PRS:
          "${{ join(github.event.workflow_run.pull_requests.*.number, ' ') }}",
        BASE: "${{ github.ref_name }}",
        DEFAULT_BRANCH: "${{ github.event.repository.default_branch }}",
        WORKFLOW_REF: "${{ github.workflow_ref }}",
      })
    })
  })
})

// This repo's stub is the bytes every caller's generated stub carries (README
// § The stubs every caller carries): the five events, and the ceiling both
// jobs need. Only two lines are a repo's own.
describe("evaluator-gate.yml — the stub every caller carries", () => {
  const stub = load("evaluator-gate.yml")
  const text = read("evaluator-gate.yml")
  // What the operator's registry does to these bytes for one caller.
  const render = (ci, target) =>
    text
      .replace(
        "    workflows: [build]\n",
        `    workflows: [${ci.join(", ")}]\n`,
      )
      .replace(
        /( {6}LOOP_APP_PRIVATE_KEY: .*\n)$/,
        target ? `$1      TARGET_TOKEN: \${{ secrets.${target} }}\n` : "$1",
      )

  it("listens on the five events and no other", () => {
    expect(stub.on).toEqual({
      pull_request: {
        types: [
          "opened",
          "reopened",
          "ready_for_review",
          "converted_to_draft",
          "synchronize",
          "edited",
        ],
      },
      workflow_dispatch: {
        inputs: {
          pr: {
            description: "The pull request to gate.",
            required: true,
            type: "string",
          },
        },
      },
      workflow_run: { workflows: ["build"], types: ["completed"] },
      issue_comment: { types: ["created", "edited"] },
      push: { branches: ["develop"] },
    })
  })

  // A comment edit is skipped in the stub unless it writes a Routine's
  // answer into a run comment on a PR; every other event reaches the body.
  describe("an answered run", () => {
    const only = stub.jobs.evaluator.if
    it("filters a comment edit at the job, on the PR and both markers", () => {
      expect(only).toBe(
        "github.event_name != 'issue_comment' || github.event.action != 'edited' || (github.event.issue.pull_request && contains(github.event.comment.body, '<!-- pr-run ') && contains(github.event.comment.body, '<!-- pr-answer '))",
      )
    })

    it.each([
      [
        "the edit that writes an answer into a run comment",
        commentEvent("edited", ANSWERED),
        true,
      ],
      [
        "a run comment edited before its answer",
        commentEvent("edited", RUN),
        false,
      ],
      [
        "an answered run on an issue",
        commentEvent("edited", ANSWERED, { pr: false }),
        false,
      ],
      ["any other comment edit", commentEvent("edited", "typo fixed"), false],
      [
        "a new comment, for the body to judge",
        commentEvent("created", "/autofix"),
        true,
      ],
      [
        "a pull request event",
        { event_name: "pull_request", event: { action: "opened" } },
        true,
      ],
      ["a push", { event_name: "push", event: {} }, true],
    ])("%s: the job runs is %s", (_, github, runs) => {
      expect(evaluate(only, github)).toBe(runs)
    })

    it("every edit the stub lets through, the body gates", () => {
      const body = load("_reusable-evaluator-gate.yml").jobs.gate.if
      const github = commentEvent("edited", ANSWERED)
      expect(evaluate(only, github) && evaluate(body, github)).toBe(true)
    })
  })

  it("names this repo's CI workflow as the finished run", () => {
    expect(load("build-check.yml").name).toBe("build")
  })

  // ops's fleet/registry.mjs stubsFor appends a repo's TARGET_TOKEN line
  // after the last secret line, so that line must stay last.
  it("holds its two caller lines where the registry writes them", () => {
    expect(text.match(/^ {4}workflows: \[build\]\n/gm)).toHaveLength(1)
    expect(
      text.endsWith(
        "      LOOP_APP_PRIVATE_KEY: ${{ secrets.LOOP_APP_PRIVATE_KEY }}\n",
      ),
    ).toBe(true)
    expect(render(["build"], null)).toBe(text)
  })

  // chrisgriffin/ops#3094: the gate mints the loop App's token from these,
  // and prefers it over a caller's TARGET_TOKEN.
  it("passes the two fire tokens and the loop App's secrets, and no OPS_GH_TOKEN", () => {
    expect(stub.jobs.evaluator.secrets).toEqual({
      EVALUATOR_FIRE_TOKEN: "${{ secrets.EVALUATOR_FIRE_TOKEN }}",
      AUTOFIX_FIRE_TOKEN: "${{ secrets.AUTOFIX_FIRE_TOKEN }}",
      LOOP_APP_ID: "${{ secrets.LOOP_APP_ID }}",
      LOOP_APP_PRIVATE_KEY: "${{ secrets.LOOP_APP_PRIVATE_KEY }}",
    })
  })

  it("a caller's copy differs only in its CI names and its TARGET_TOKEN line", () => {
    const copy = yaml.load(
      render(["Build Check", "Storybook Check"], "RELEASE_PR_TOKEN"),
    )
    expect(copy.on.workflow_run.workflows).toEqual([
      "Build Check",
      "Storybook Check",
    ])
    expect(copy.jobs.evaluator.secrets).toEqual({
      ...stub.jobs.evaluator.secrets,
      TARGET_TOKEN: "${{ secrets.RELEASE_PR_TOKEN }}",
    })
    expect({
      ...copy,
      on: { ...copy.on, workflow_run: null },
      jobs: null,
    }).toEqual({
      ...stub,
      on: { ...stub.on, workflow_run: null },
      jobs: null,
    })
  })

  it("grants the union of the body's two jobs", () => {
    expect(stub.permissions).toEqual({
      actions: "write",
      checks: "read",
      contents: "read",
      issues: "write",
      "pull-requests": "write",
      statuses: "write",
    })
  })

  it("this repo's build / ci skips a draft and still runs on push (workflows#48)", () => {
    expect(load("build-check.yml").jobs.ci.if).toBe(
      "github.event_name == 'push' || github.event.pull_request.draft == false",
    )
  })
})

describe("the pr-loop-gate action — the gate script keeps its one home in chrisgriffin/ops", () => {
  const a = action("pr-loop-gate")
  const steps = a.runs.steps

  it("is composite, and requires the token that reads the script", () => {
    expect(a.runs.using).toBe("composite")
    expect(a.inputs["ops-token"].required).toBe(true)
    const guard = steps.find(s => (s.run || "").includes("OPS_TOKEN"))
    expect(guard.env.OPS_TOKEN).toBe("${{ inputs.ops-token }}")
    expect(guard.run).toContain("exit 1")
  })

  it("clones chrisgriffin/ops at develop with that token, nothing persisted, and never the caller's tree", () => {
    const checkouts = steps.filter(s =>
      (s.uses || "").startsWith("actions/checkout@"),
    )
    expect(checkouts).toHaveLength(1)
    expect(checkouts[0].with).toMatchObject({
      repository: "chrisgriffin/ops",
      ref: "develop",
      token: "${{ inputs.ops-token }}",
      path: ".pr-loop-gate",
      "persist-credentials": false,
    })
  })

  it("runs the script from that checkout with the caller's token, both fire tokens and the optional user token in its environment", () => {
    const run = steps.find(s => (s.run || "").includes("gate.mjs"))
    expect(run.run.trim()).toBe("node .pr-loop-gate/pr-loop/gate.mjs")
    expect(run.env).toEqual({
      GITHUB_TOKEN: "${{ inputs.github-token }}",
      EVALUATOR_FIRE_TOKEN: "${{ inputs.evaluator-fire-token }}",
      AUTOFIX_FIRE_TOKEN: "${{ inputs.autofix-fire-token }}",
      TARGET_TOKEN: "${{ inputs.target-token }}",
      // #59, ops#2996: the script starts ops's sweep for the PR's event.
      OPS_TOKEN: "${{ inputs.ops-token }}",
      // The PRs the body resolved; no caller is on a body that sends none.
      GATE_PRS: "${{ inputs.prs }}",
    })
    expect(a.inputs["target-token"].required).toBe(false)
    expect(a.inputs.prs.required).toBe(true)
    expect(a.inputs.prs.default).toBeUndefined()
  })
})

// No caller is on `v1`, so no workflow or action here dispatches one of the
// operator's sweeps by type: the `dispatch-sweep` action is gone. The gate
// script `pr-loop-gate` runs out of the operator hands the PRs it gates to
// ops's reconciler and nothing else; its `ops-token` checks that script out.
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

  it("the actions directory holds pr-loop-gate and repo-standard only", () => {
    expect(readdirSync(ACTIONS).sort()).toEqual([
      "pr-loop-gate",
      "repo-standard",
    ])
  })

  it("the scan reaches every action's files, not only the workflows", () => {
    expect(SCANNED).toContain(
      join(".github", "actions", "pr-loop-gate", "action.yml"),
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
  test.each([
    ["evaluator-gate.yml", "_reusable-evaluator-gate.yml"],
    ["claude-mention.yml", "_reusable-claude-mention.yml"],
  ])(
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
    expect(FILES).toEqual([
      ...BODIES,
      "build-check.yml",
      "claude-mention.yml",
      "evaluator-gate.yml",
    ])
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
