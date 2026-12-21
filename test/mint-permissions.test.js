/**
 * #185: every App token mint here asks only for what the loop App's
 * installation grants. GitHub refuses a mint that names a permission, or a
 * level, the installation lacks, and a body change is graded by the body
 * already on `develop`, so a too-wide mint first ran after #166 merged and
 * failed every caller's gate. `.github/loop-app/permissions.json` is the
 * grant, written once; `loop-app-permissions.yml` holds it to the live one.
 */
const { spawnSync } = require("child_process")
const { readdirSync, readFileSync, writeFileSync } = require("fs")
const { join } = require("path")
const yaml = require("js-yaml")
const { readWorkflow } = require("./workflow-file")
const { tmp } = require("./tmp")

const ROOT = join(__dirname, "..")
const LOOP_APP = join(ROOT, ".github", "loop-app")
const GRANT = JSON.parse(
  readFileSync(join(LOOP_APP, "permissions.json"), "utf8"),
)
const LEVELS = ["read", "write", "admin"]

/** Every `create-github-app-token` step in a workflow or composite action. */
function mintsIn(doc) {
  const steps = [
    ...Object.values(doc.jobs ?? {}).flatMap(j => j.steps ?? []),
    ...(doc.runs?.steps ?? []),
  ]
  return steps.filter(s =>
    String(s.uses ?? "").startsWith("actions/create-github-app-token@"),
  )
}

/** One line per `permission-*` input the grant does not cover. */
function mintFindings(file, doc, grant) {
  return mintsIn(doc).flatMap(step =>
    Object.entries(step.with ?? {})
      .filter(([k]) => k.startsWith("permission-"))
      .flatMap(([input, level]) => {
        const name = input.slice("permission-".length).replaceAll("-", "_")
        const granted = grant[name]
        if (granted && LEVELS.indexOf(level) <= LEVELS.indexOf(granted))
          return []
        return [
          `${file}: ${input}: ${level} — the installation grants ${granted ? `${name}: ${granted}` : `no ${name}`}`,
        ]
      }),
  )
}

const FILES = [
  ...readdirSync(join(ROOT, ".github", "workflows"))
    .filter(f => f.endsWith(".yml"))
    .map(f => join(".github", "workflows", f)),
  ...readdirSync(join(ROOT, ".github", "actions")).map(a =>
    join(".github", "actions", a, "action.yml"),
  ),
]
const load = f => yaml.load(readFileSync(join(ROOT, f), "utf8"))

describe("#185: every App token mint asks only for what the installation grants", () => {
  it("the grant is written once, in GitHub's names and levels", () => {
    expect(Object.keys(GRANT).length).toBeGreaterThan(0)
    for (const [name, level] of Object.entries(GRANT)) {
      expect(name).toMatch(/^[a-z_]+$/)
      expect(LEVELS).toContain(level)
    }
  })

  it("the scan finds a mint to check", () => {
    expect(FILES.flatMap(f => mintsIn(load(f)))).not.toHaveLength(0)
  })

  test.each(FILES)("%s asks for nothing the installation lacks", file => {
    expect(mintFindings(file, load(file), GRANT)).toEqual([])
  })

  it("names the file and the permission when a mint asks for one not granted", () => {
    const doc = {
      jobs: {
        j: {
          steps: [
            {
              uses: "actions/create-github-app-token@abc",
              with: {
                "permission-contents": "write",
                "permission-workflows": "write",
              },
            },
          ],
        },
      },
    }
    expect(mintFindings("x.yml", doc, { contents: "write" })).toEqual([
      "x.yml: permission-workflows: write — the installation grants no workflows",
    ])
  })

  it("names a level above the grant, in a composite action too", () => {
    const doc = {
      runs: {
        steps: [
          {
            uses: "actions/create-github-app-token@abc",
            with: { "permission-pull-requests": "write" },
          },
        ],
      },
    }
    expect(
      mintFindings("a/action.yml", doc, { pull_requests: "read" }),
    ).toEqual([
      "a/action.yml: permission-pull-requests: write — the installation grants pull_requests: read",
    ])
  })
})

describe("#185: drift.mjs holds the grant to the installation's live permissions", () => {
  const run = (...args) => {
    const r = spawnSync("node", [join(LOOP_APP, "drift.mjs"), ...args], {
      encoding: "utf8",
      env: { PATH: process.env.PATH },
    })
    return { code: r.status, out: r.stdout + r.stderr }
  }
  const drift = live => {
    const file = join(tmp("mint-"), "live.json")
    writeFileSync(file, JSON.stringify(live))
    return run("--live", file)
  }

  it("passes when the installation grants exactly the list", () => {
    const r = drift({ ...GRANT })
    expect(r.out).toMatch(/ match /)
    expect(r.code).toBe(0)
  })

  it("fails naming each permission added, dropped or changed", () => {
    const [first, second] = Object.keys(GRANT)
    const live = { ...GRANT, workflows: "write" }
    delete live[first]
    live[second] = GRANT[second] === "admin" ? "read" : "admin"
    const r = drift(live)
    expect(r.code).toBe(1)
    expect(r.out).toContain(`workflows: write is granted but not in the list`)
    expect(r.out).toContain(
      `${first}: ${GRANT[first]} is listed but not granted`,
    )
    expect(r.out).toContain(
      `${second}: the list says ${GRANT[second]}, the installation grants ${live[second]}`,
    )
  })

  it("refuses to run with no live permissions and no App credentials", () => {
    const r = run()
    expect(r.code).toBe(2)
    expect(r.out).toMatch(/LOOP_APP_ID/)
  })
})

describe("#185: loop-app-permissions.yml runs the drift check on a schedule, by hand, and on a PR that changes the grant or a mint", () => {
  const { doc } = readWorkflow("loop-app-permissions.yml")

  it("is scheduled and dispatchable, and reads nothing it can write", () => {
    expect(Object.keys(doc.on).sort()).toEqual([
      "pull_request",
      "schedule",
      "workflow_dispatch",
    ])
    expect(doc.on.schedule).toHaveLength(1)
    expect(doc.permissions).toEqual({ contents: "read" })
  })

  // Review of #185: a PR that widens the list and the mint together passes
  // the scan, so the PR itself runs the drift check against the live grant.
  it("runs on a PR that changes the grant or any mint's file", () => {
    expect(doc.on.pull_request.paths).toEqual([
      ".github/loop-app/**",
      ".github/workflows/**",
      ".github/actions/**",
    ])
  })

  it("runs drift.mjs with the App's two secrets by name", () => {
    const steps = doc.jobs.drift.steps
    const run = steps.find(s => String(s.run ?? "").includes("drift.mjs"))
    expect(run.run.trim()).toBe("node .github/loop-app/drift.mjs")
    expect(run.env).toEqual({
      LOOP_APP_ID: "${{ secrets.LOOP_APP_ID }}",
      LOOP_APP_PRIVATE_KEY: "${{ secrets.LOOP_APP_PRIVATE_KEY }}",
      OWNER: "${{ github.repository_owner }}",
    })
  })
})
