/**
 * @jest-environment node
 *
 * The fleet's npm (workflows#151): `.github/actions/setup-npm` is the one
 * place its version is written, and every workflow job here that sets up
 * Node runs it after setup-node and before its install, under that install's
 * own `if:` (so a job that skips its install skips it too). Node 22 bundles
 * npm 10, whose `npm ci` refused a lockfile npm 11 wrote on the Mac
 * (weather-star#42); a job that sets up Node without it brings that back.
 */
const {
  chmodSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} = require("fs")
const { execFileSync } = require("child_process")
const { join } = require("path")
const os = require("os")
const yaml = require("js-yaml")

const ROOT = join(__dirname, "..")
const WORKFLOWS = join(ROOT, ".github", "workflows")
const ACTIONS = join(ROOT, ".github", "actions")
const ACTION = join(ACTIONS, "setup-npm", "action.yml")

/** A step that installs the repo's own dependencies. */
const INSTALLS = [
  /^\s*npm ci\b/m,
  /\$\{\{\s*inputs\.install_command\s*\}\}/,
  /\$\{\{\s*inputs\.build_command\s*\}\}/,
]
const installs = step =>
  typeof step.run === "string" && INSTALLS.some(re => re.test(step.run))
const setsUpNode = step => /^actions\/setup-node@/.test(step.uses ?? "")
const setsUpNpm = step =>
  /(^|\/)\.github\/actions\/setup-npm(@develop)?$/.test(step.uses ?? "")

const jobs = [
  ...readdirSync(WORKFLOWS)
    .filter(f => /\.ya?ml$/.test(f))
    .flatMap(file =>
      Object.entries(
        yaml.load(readFileSync(join(WORKFLOWS, file), "utf8")).jobs ?? {},
      ).map(([name, job]) => ({ file, name, steps: job.steps ?? [] })),
    ),
  // An action's steps run in its caller's job, so one that sets up Node for
  // itself owes the same (#205).
  ...readdirSync(ACTIONS).map(name => ({
    file: "actions",
    name,
    steps: yaml.load(readFileSync(join(ACTIONS, name, "action.yml"), "utf8"))
      .runs.steps,
  })),
]
const installing = jobs.filter(j => j.steps.some(installs))

describe("the setup-npm action", () => {
  const action = yaml.load(readFileSync(ACTION, "utf8"))
  const [step] = action.runs.steps

  test("is a composite action of one step", () => {
    expect(action.runs.using).toBe("composite")
    expect(action.runs.steps).toHaveLength(1)
  })

  test("writes the fleet's npm version once, as NPM_VERSION", () => {
    expect(step.env.NPM_VERSION).toMatch(/^\d+(\.\d+){0,2}$/)
    expect(Number(step.env.NPM_VERSION.split(".")[0])).toBeGreaterThanOrEqual(
      11,
    )
    expect(step.run).toContain('"npm@$NPM_VERSION"')
  })

  test("never upgrades npm with the npm it replaces (workflows#157)", () => {
    // The bundled npm installing over its own global tree can crash loading
    // a module the new tree dropped (MODULE_NOT_FOUND promise-retry).
    const installs = step.run
      .split("\n")
      .filter(line => /\bnpm install\b/.test(line))
    expect(installs).toHaveLength(1)
    expect(installs[0]).toMatch(/--prefix "\$prefix"/)
    expect(step.run).toMatch(/^\s*prefix="\$RUNNER_TEMP\/[\w-]+"$/m)
    expect(step.run).toMatch(/"\$prefix\/bin" >> "\$GITHUB_PATH"/)
  })

  test("does nothing the second time in one job (workflows#200)", () => {
    // npm-publish calls it too, after a build_command's own call: a second
    // install would be npm replacing its own tree, the crash above.
    const dir = mkdtempSync(join(os.tmpdir(), "setup-npm-"))
    const log = join(dir, "calls.log")
    // Stands in for the bundled npm: "installs" itself into the prefix.
    writeFileSync(
      join(dir, "npm"),
      `#!/bin/sh\necho "npm $*" >> "${log}"\n` +
        `[ "$1" != install ] || { mkdir -p "$3/bin" && cp "$0" "$3/bin/npm"; }\n`,
    )
    chmodSync(join(dir, "npm"), 0o755)
    const paths = join(dir, "github-path")
    const env = {
      PATH: `${dir}:${process.env.PATH}`,
      RUNNER_TEMP: dir,
      GITHUB_PATH: paths,
      NPM_VERSION: "11",
    }
    for (let i = 0; i < 2; i++)
      execFileSync("bash", ["-eo", "pipefail", "-c", step.run], { env })
    expect(readFileSync(log, "utf8").match(/^npm install /gm)).toHaveLength(1)
    expect(readFileSync(paths, "utf8")).toContain("/fleet-npm/bin")
  })

  test("leaves the bundled npm on the path when the new one cannot run (workflows#200)", () => {
    const dir = mkdtempSync(join(os.tmpdir(), "setup-npm-"))
    writeFileSync(
      join(dir, "npm"),
      `#!/bin/sh\nmkdir -p "$3/bin" && printf '#!/bin/sh\\nexit 1\\n' > "$3/bin/npm" && chmod +x "$3/bin/npm"\n`,
    )
    chmodSync(join(dir, "npm"), 0o755)
    const paths = join(dir, "github-path")
    writeFileSync(paths, "")
    const env = {
      PATH: `${dir}:${process.env.PATH}`,
      RUNNER_TEMP: dir,
      GITHUB_PATH: paths,
      NPM_VERSION: "11",
    }
    expect(() =>
      execFileSync("bash", ["-eo", "pipefail", "-c", step.run], { env }),
    ).toThrow()
    expect(readFileSync(paths, "utf8")).toBe("")
  })

  test("is the only place in .github that names an npm version", () => {
    const named = readdirSync(WORKFLOWS)
      .filter(f => /\.ya?ml$/.test(f))
      .filter(f => /npm@\d/.test(readFileSync(join(WORKFLOWS, f), "utf8")))
    expect(named).toEqual([])
  })
})

describe("every workflow job that sets up Node (workflows#151)", () => {
  const nodeJobs = jobs.filter(j => j.steps.some(setsUpNode))

  test("there are such jobs to check", () => {
    expect(nodeJobs.map(j => `${j.file}:${j.name}`)).toEqual(
      expect.arrayContaining([
        "_reusable-node-ci.yml:ci",
        "_reusable-release-pr.yml:release-pr",
        "_reusable-create-github-release.yml:release",
        "build-check.yml:ci",
        "actions:vscode-publish",
      ]),
    )
    expect(installing.every(j => nodeJobs.includes(j))).toBe(true)
  })

  test.each(nodeJobs.map(j => [`${j.file}:${j.name}`, j]))(
    "%s runs setup-npm after setup-node and before its first install",
    (_, { steps }) => {
      const node = steps.findIndex(setsUpNode)
      const npm = steps.findIndex(setsUpNpm)
      const install = steps.findIndex(installs)
      expect(npm).toBeGreaterThan(node)
      if (install >= 0) expect(npm).toBeLessThan(install)
    },
  )

  test.each(installing.map(j => [`${j.file}:${j.name}`, j]))(
    "%s runs setup-npm whenever it runs its install",
    (_, { steps }) => {
      const npm = steps.find(setsUpNpm)
      const install = steps.find(installs)
      // An install behind an `if:` needs npm behind the same one, or none.
      if (npm.if) expect(npm.if).toBe(install.if)
    },
  )
})
