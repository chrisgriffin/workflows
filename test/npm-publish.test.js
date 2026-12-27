/**
 * @jest-environment node
 *
 * `.github/actions/npm-publish` — the one `npm publish`, run by the release
 * job and by the by-hand retry (workflows#200). On the public npm registry a
 * caller granting `id-token: write` publishes by trusted publishing first,
 * with the stored token as the fallback. The action's own shell runs here,
 * with `npm` stubbed.
 */
const { chmodSync, mkdtempSync, readFileSync, writeFileSync } = require("fs")
const { spawnSync } = require("child_process")
const { join } = require("path")
const os = require("os")
const yaml = require("js-yaml")
const { readWorkflow } = require("./workflow-file")

const ACTION = join(__dirname, "../.github/actions/npm-publish/action.yml")
const action = yaml.load(readFileSync(ACTION, "utf8"))
const [decide, setupNpm, publish] = action.runs.steps
const release = readWorkflow("_reusable-create-github-release.yml").doc

const NPMJS = "https://registry.npmjs.org"
const PACKAGES = "https://npm.pkg.github.com"

// What npm 11.21 prints at `--loglevel verbose`, without the lines around it.
const REASON = "OIDC token exchange error - package not found"
const NOT_SIGNED_IN = `npm verbose oidc Failed token exchange request with body message: ${REASON}
npm error code ENEEDAUTH
npm error need auth This command requires you to be logged in to https://registry.npmjs.org/
npm error A complete log of this run can be found in: /tmp/x.log
`
const FORBIDDEN = `npm verbose oidc Successfully retrieved and set token
npm verbose oidc Failed to set provenance with message: Unknown error
npm error code E403
npm error 403 403 Forbidden - PUT https://registry.npmjs.org/pkg - direct publish is not allowed
`

const WARNING = /^::warning::.*$/gm
const ERROR = /^::error::.*$/gm
const USED = /^::notice::Published pkg@1\.2\.3 by trusted publishing/m

/** A step's script, run as a composite action's `shell: bash` runs it. */
function bash(script, { cwd, env }) {
  const res = spawnSync(
    "bash",
    ["--noprofile", "--norc", "-eo", "pipefail", "-c", script],
    { cwd, encoding: "utf8", env },
  )
  return { status: res.status, out: res.stdout + res.stderr }
}

/**
 * Both scripts of the action. `trusted` and `stored` are what npm does on
 * each route: `{ exit, says, hangs }`. `served` is what each `npm view` in
 * turn finds, the last answer repeating.
 */
function run({
  registry = NPMJS,
  grant = true,
  token = "npm-token",
  provenance = "false",
  served = [false],
  trusted = {},
  stored = {},
}) {
  const dir = mkdtempSync(join(os.tmpdir(), "npm-publish-"))
  const at = name => join(dir, name)
  writeFileSync(at("package.json"), '{"name":"pkg","version":"1.2.3"}')
  writeFileSync(at("calls.log"), "")
  writeFileSync(at("output"), "")
  writeFileSync(at("plan.json"), JSON.stringify({ served, trusted, stored }))
  writeFileSync(
    at("npm"),
    `#!${process.execPath}
const fs = require("fs")
const args = process.argv.slice(2)
const { NODE_AUTH_TOKEN: token = "unset", NPM_ID_TOKEN: id = "unset" } = process.env
fs.appendFileSync(${JSON.stringify(at("calls.log"))}, \`npm \${args.join(" ")} token=\${token} id=\${id}\\n\`)
const plan = JSON.parse(fs.readFileSync(${JSON.stringify(at("plan.json"))}, "utf8"))
if (args[0] === "view") {
  const found = plan.served.length > 1 ? plan.served.shift() : plan.served[0]
  fs.writeFileSync(${JSON.stringify(at("plan.json"))}, JSON.stringify(plan))
  process.exit(found ? 0 : 1)
}
const does = token === "" ? plan.trusted : plan.stored
process.stderr.write(does.says || "")
if (does.hangs) setTimeout(() => {}, 60000)
else process.exit(does.exit || 0)
`,
  )
  chmodSync(at("npm"), 0o755)
  const env = {
    PATH: `${dir}:${process.env.PATH}`,
    GITHUB_OUTPUT: at("output"),
    GITHUB_REPOSITORY: "owner/repo",
    REGISTRY: registry,
    PROVENANCE: provenance,
    NODE_AUTH_TOKEN: token,
    ...(grant && { ACTIONS_ID_TOKEN_REQUEST_URL: "https://id.example" }),
  }
  const first = bash(decide.run, { cwd: dir, env })
  expect(first).toEqual({ status: 0, out: "" })
  const outputs = readFileSync(at("output"), "utf8")
  // The backoff's waits, kept and zeroed, so a test checks each ask fast.
  let script = publish.run.replace(
    /LANDED_WAITS=\([\d ]+\)/,
    "LANDED_WAITS=(0 0 0)",
  )
  if (trusted.hangs)
    script = script.replace(/TRUSTED_LIMIT=\d+/, "TRUSTED_LIMIT=1")
  const res = bash(script, {
    cwd: dir,
    env: { ...env, TRUSTED: /^trusted=(.*)$/m.exec(outputs)?.[1] ?? "" },
  })
  const calls = readFileSync(at("calls.log"), "utf8").trim().split("\n")
  return {
    ...res,
    publishes: calls.filter(c => c.startsWith("npm publish")),
    views: calls.filter(c => c.startsWith("npm view")).length,
  }
}

describe("trusted publishing on the public npm registry (#200)", () => {
  it("publishes with the run's ID token, and never reads the stored token", () => {
    const r = run({})
    expect(r.status).toBe(0)
    expect(r.publishes).toEqual([
      "npm publish --loglevel verbose token= id=unset",
    ])
    expect(r.out).not.toMatch(WARNING)
    // What says the stored token can go: a skipped version has no warning
    // either, so the absence of one proves nothing.
    expect(r.out).toMatch(USED)
  })

  it("needs no stored token at all", () => {
    const r = run({ token: "" })
    expect(r.status).toBe(0)
    expect(r.publishes).toHaveLength(1)
  })

  it.each([
    ["npm refuses the sign-in", NOT_SIGNED_IN, REASON],
    [
      "npm signs in and refuses the publish",
      FORBIDDEN,
      "direct publish is not allowed",
    ],
  ])(
    "falls back to NPM_TOKEN when %s: green, one warning with the reason",
    (_, says, reason) => {
      const r = run({ trusted: { exit: 1, says } })
      expect(r.status).toBe(0)
      // The second attempt must not sign in with the ID token again.
      expect(r.publishes).toEqual([
        "npm publish --loglevel verbose token= id=unset",
        "npm publish token=npm-token id=unused",
      ])
      const warnings = r.out.match(WARNING)
      expect(warnings).toHaveLength(1)
      expect(warnings[0]).toContain(reason)
      expect(warnings[0]).toContain("February 28, 2027")
      expect(r.out).not.toMatch(ERROR)
      expect(r.out).not.toMatch(USED)
    },
  )

  it("fails with the reason when there is no NPM_TOKEN to fall back to", () => {
    const r = run({ token: "", trusted: { exit: 1, says: NOT_SIGNED_IN } })
    expect(r.status).not.toBe(0)
    expect(r.publishes).toHaveLength(1)
    const errors = r.out.match(ERROR)
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain(REASON)
    expect(errors[0]).toContain("the caller passed no NPM_TOKEN")
  })

  it("fails when both routes are refused", () => {
    const r = run({
      trusted: { exit: 1, says: NOT_SIGNED_IN },
      stored: { exit: 1 },
    })
    expect(r.status).not.toBe(0)
    expect(r.publishes).toHaveLength(2)
  })

  it("cuts off a trusted attempt that stalls, then uses NPM_TOKEN", () => {
    const r = run({ trusted: { hangs: true } })
    expect(r.status).toBe(0)
    expect(r.publishes).toHaveLength(2)
    expect(r.out.match(WARNING)[0]).toContain("timed out after 1s")
  })

  it("publishes once when the trusted attempt failed after its upload landed, and says what failed", () => {
    const says = "npm error code 1\nnpm error command sh -c ./postpublish\n"
    const r = run({ served: [false, true], trusted: { exit: 1, says } })
    expect(r.status).toBe(0)
    expect(r.publishes).toHaveLength(1)
    expect(r.out.match(WARNING)[0]).toMatch(
      /pkg@1\.2\.3 is on the registry.*sh -c \.\/postpublish/,
    )
  })

  // The registry can serve a cached list without the version for a while
  // after its upload, so one ask right after a failure is not enough.
  it("asks again with a backoff, and counts a version that shows up late as published", () => {
    const says = "npm error code 1\nnpm error command sh -c ./postpublish\n"
    const r = run({
      served: [false, false, false, true],
      trusted: { exit: 1, says },
    })
    expect(r.status).toBe(0)
    expect(r.publishes).toHaveLength(1)
    expect(r.out.match(WARNING)).toHaveLength(1)
    expect(r.out.match(WARNING)[0]).toMatch(/pkg@1\.2\.3 is on the registry/)
  })

  it("counts a fallback refused over a version that landed as published", () => {
    const r = run({
      // Missing at the start and on every ask after the trusted attempt.
      served: [false, false, false, false, false, true],
      trusted: { exit: 1, says: "npm error code 1\n" },
      stored: {
        exit: 1,
        says: "npm error 403 You cannot publish over the previously published versions: 1.2.3.\n",
      },
    })
    expect(r.status).toBe(0)
    expect(r.publishes).toHaveLength(2)
    expect(r.out).not.toMatch(ERROR)
    expect(r.out.match(WARNING).at(-1)).toMatch(
      /pkg@1\.2\.3 is on the registry.*stored-token fallback/,
    )
  })

  it("asks the registry a bounded number of times before it reds", () => {
    const r = run({
      trusted: { exit: 1, says: NOT_SIGNED_IN },
      stored: { exit: 1 },
    })
    expect(r.status).not.toBe(0)
    // One ask up front, then four after each failed publish.
    expect(r.views).toBe(9)
  })

  it("asks for provenance on both routes when the caller does", () => {
    const r = run({
      provenance: "true",
      trusted: { exit: 1, says: NOT_SIGNED_IN },
    })
    expect(r.publishes).toHaveLength(2)
    for (const call of r.publishes)
      expect(call).toMatch(/^npm publish --provenance --access public /)
  })
})

describe("every other publish, unchanged (#200)", () => {
  it.each([
    ["GitHub Packages, with the grant", { registry: PACKAGES }],
    ["the public npm registry, without the grant", { grant: false }],
  ])("%s: one publish with the token", (_, options) => {
    const r = run(options)
    expect(r.status).toBe(0)
    expect(r.publishes).toEqual(["npm publish token=npm-token id=unset"])
    expect(r.out).not.toMatch(WARNING)
  })

  it("names the missing grant and token when a caller has neither", () => {
    const r = run({ grant: false, token: "" })
    expect(r.status).not.toBe(0)
    expect(r.publishes).toEqual([])
    expect(r.out.match(ERROR)[0]).toMatch(/id-token: write.*NPM_TOKEN/)
  })

  it("reds when that publish fails", () => {
    const r = run({ grant: false, stored: { exit: 1 } })
    expect(r.status).not.toBe(0)
  })

  it("counts a failed publish whose version landed as published", () => {
    const r = run({
      grant: false,
      served: [false, false, true],
      stored: { exit: 1 },
    })
    expect(r.status).toBe(0)
    expect(r.publishes).toHaveLength(1)
    expect(r.out.match(WARNING)[0]).toMatch(/pkg@1\.2\.3 is on the registry/)
  })

  it.each([
    ["trusted", {}],
    ["stored token", { grant: false }],
  ])("skips a version already published, green (%s)", (_, options) => {
    const r = run({ ...options, served: [true] })
    expect(r.status).toBe(0)
    expect(r.publishes).toEqual([])
    expect(r.out).toMatch(/pkg@1\.2\.3 is already on the registry/)
  })
})

describe("the wiring", () => {
  it("installs npm 11 for the trusted route only: Node 22's npm 10 has none", () => {
    expect(setupNpm.uses).toBe(
      "chrisgriffin/workflows/.github/actions/setup-npm@develop",
    )
    expect(setupNpm.if).toBe(`steps.${decide.id}.outputs.trusted == 'true'`)
    // A failed install leaves the bundled npm, which the fallback can use.
    expect(setupNpm["continue-on-error"]).toBe(true)
    expect(publish.env.TRUSTED).toBe(
      `\${{ steps.${decide.id}.outputs.trusted }}`,
    )
  })

  // npm waits 5 minutes on a stalled sign-in, on the fallback too, and a
  // build_command and the installs run in the same job.
  it("both callers name the registry and leave room for a stalled attempt", () => {
    const limit = Number(/TRUSTED_LIMIT=(\d+)/.exec(publish.run)[1])
    for (const job of [release.jobs.release, release.jobs.republish]) {
      const step = job.steps.at(-1)
      expect(step.uses).toMatch(/actions\/npm-publish@develop$/)
      expect(step.with.registry).toBe("${{ inputs.npm_registry_url }}")
      expect(job["timeout-minutes"] * 60).toBeGreaterThan(limit + 300 + 600)
    }
  })

  it("adds no permissions: key, so the caller's grant is the only switch", () => {
    expect(release.permissions).toBeUndefined()
    expect(release.jobs.release.permissions).toBeUndefined()
    expect(release.jobs.republish.permissions).toBeUndefined()
  })
})
