/**
 * @jest-environment node
 *
 * `.github/actions/copied-code` — the copied-code check every caller of
 * _reusable-node-ci.yml runs on a pull request (#169). The script runs here
 * as the action runs it, `node check-copies.mjs` in a git repo built in tmp
 * whose HEAD is a pull request's merge commit. jscpd is the real one: a fake
 * `npx` first on PATH hands the call to node_modules, so nothing downloads.
 */
const {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require("fs")
const { spawnSync } = require("child_process")
const { tmpdir } = require("os")
const { dirname, join } = require("path")
const yaml = require("js-yaml")

const ROOT = join(__dirname, "..")
const ACTION = join(ROOT, ".github", "actions", "copied-code")
const SCRIPT = join(ACTION, "check-copies.mjs")
const PINNED = require("../package.json").devDependencies.jscpd

const tmps = []
const tmp = prefix => {
  const d = mkdtempSync(join(tmpdir(), prefix))
  tmps.push(d)
  return d
}
afterAll(() => tmps.forEach(d => rmSync(d, { recursive: true, force: true })))

/** A directory holding one executable `npx` with this shell body. */
function npx(body) {
  const bin = tmp("copied-code-bin-")
  writeFileSync(join(bin, "npx"), `#!/bin/sh\n${body}\n`)
  chmodSync(join(bin, "npx"), 0o755)
  return bin
}
// The call the script must make, handed to the jscpd in node_modules.
const REAL = npx(
  [
    `[ "$1" = "--yes" ] && [ "$2" = "jscpd@${PINNED}" ] || {`,
    `  echo "unexpected npx call: $*" >&2; exit 97; }`,
    "shift 2",
    `exec "${join(ROOT, "node_modules", ".bin", "jscpd")}" "$@"`,
  ].join("\n"),
)
const CRASH = npx('echo "jscpd blew up" >&2; exit 2')

function git(cwd, ...args) {
  const r = spawnSync(
    "git",
    ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
    { cwd, encoding: "utf8" },
  )
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`)
  return r.stdout
}
function write(cwd, files) {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true })
    writeFileSync(join(cwd, file), text)
  }
}

/**
 * A repo holding `base`, whose HEAD merges a pull request into a base that
 * moved on: the tree actions/checkout hands a pull_request run, its first
 * parent the base. `change` makes the pull request's commit: files to write,
 * or a function given the checkout. `merge: false` stops at the base commit.
 */
function repo(base, change = {}, { merge = true } = {}) {
  const cwd = tmp("copied-code-")
  git(cwd, "init", "-q", "-b", "main")
  write(cwd, { "README.md": "# a repo\n", ...base })
  git(cwd, "add", "-A")
  git(cwd, "commit", "-qm", "base")
  if (!merge) return cwd
  git(cwd, "switch", "-qc", "pr")
  if (typeof change === "function") change(cwd)
  else write(cwd, change)
  git(cwd, "add", "-A")
  git(cwd, "commit", "-qm", "pr")
  git(cwd, "switch", "-q", "main")
  write(cwd, { "NOTES.md": "the base moved on\n" })
  git(cwd, "add", "-A")
  git(cwd, "commit", "-qm", "base moves")
  git(cwd, "merge", "-q", "--no-ff", "--no-edit", "pr")
  return cwd
}

/** Run the check in `cwd`, as the action's step does. */
function check(cwd, { event = "pull_request", bin = REAL } = {}) {
  const r = spawnSync("node", [SCRIPT], {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      EVENT: event,
      PATH: `${bin}:${process.env.PATH}`,
    },
  })
  return { code: r.status, out: `${r.stdout}${r.stderr}` }
}

// Two ten-line blocks jscpd reads as different code, and a thirty-line one.
const BLOCK = `export function total(items) {
  let sum = 0
  for (const item of items) {
    if (!item || typeof item.price !== "number") continue
    const tax = item.taxable ? item.price * 0.0825 : 0
    const discount = item.coupon ? item.price * item.coupon.rate : 0
    sum += item.price + tax - discount
  }
  return Math.round(sum * 100) / 100
}
`
const OTHER = `export async function load(urls, { retries = 3 } = {}) {
  const pages = new Map()
  await Promise.all(
    urls.map(async url => {
      const response = await fetch(url, { redirect: "follow" })
      if (response.ok) pages.set(url, await response.text())
      else if (retries > 0) pages.set(url, null)
    }),
  )
  return [...pages].filter(([, text]) => text !== null)
}
`
const LONG = [
  "export function report(rows) {",
  "  const out = []",
  ...Array.from(
    { length: 26 },
    (_, i) =>
      `  if (rows[${i}] && rows[${i}].value > ${i}) out.push(rows[${i}].name + ":" + rows[${i}].value * ${i + 2})`,
  ),
  '  return out.join("\\n")',
  "}",
  "",
].join("\n")

const PASSED = /^No copied code added \(\d+ files? checked\)\.$/m

describe("the action", () => {
  const action = yaml.load(readFileSync(join(ACTION, "action.yml"), "utf8"))

  it("is composite, and runs the check as a file of its own, nothing pasted", () => {
    expect(action.runs.using).toBe("composite")
    expect(action.runs.steps).toHaveLength(1)
    expect(action.runs.steps[0].run).toBe(
      'node "$GITHUB_ACTION_PATH/check-copies.mjs"',
    )
    expect(action.runs.steps[0].env).toEqual({
      EVENT: "${{ github.event_name }}",
    })
  })

  it("pins jscpd to the version package.json installs for these tests", () => {
    expect(PINNED).toMatch(/^\d+\.\d+\.\d+$/)
    const pin = readFileSync(SCRIPT, "utf8").match(/const JSCPD = "([^"]+)"/)
    expect(pin[1]).toBe(PINNED)
  })
})

describe("a copy the pull request adds fails", () => {
  it("a new file that copies a block already in the repo, naming both places", () => {
    const r = check(
      repo({ "src/a.mjs": BLOCK, "src/c.mjs": OTHER }, { "src/b.mjs": BLOCK }),
    )
    expect(r.code).toBe(1)
    expect(r.out).toMatch(/^::error file=src\/b\.mjs,line=1::/m)
    expect(r.out).toContain("src/b.mjs:1-10 copies src/a.mjs:1-10")
    expect(r.out).not.toMatch(PASSED)
  })

  it("a block pasted into a file that was already there", () => {
    const r = check(
      repo(
        { "src/a.mjs": BLOCK, "src/c.mjs": OTHER },
        { "src/c.mjs": `${OTHER}\n${BLOCK}` },
      ),
    )
    expect(r.code).toBe(1)
    expect(r.out).toMatch(/^::error file=src\/c\.mjs,line=\d+::/m)
    expect(r.out).toMatch(/src\/c\.mjs:\d+-\d+ copies src\/a\.mjs:1-10/)
  })

  it("the same block added twice in one pull request", () => {
    const r = check(
      repo({ "src/c.mjs": OTHER }, { "src/a.mjs": BLOCK, "lib/b.mjs": BLOCK }),
    )
    expect(r.code).toBe(1)
    expect(r.out).toMatch(/^::error file=(lib\/b|src\/a)\.mjs,line=1::/m)
    expect(r.out).toContain("lib/b.mjs:1-10")
    expect(r.out).toContain("src/a.mjs:1-10")
  })

  it("whatever the repo's own .jscpd.json says", () => {
    const r = check(
      repo(
        { "src/a.mjs": BLOCK },
        {
          "src/b.mjs": BLOCK,
          ".jscpd.json": '{ "ignore": ["**/*.mjs"], "minLines": 500 }\n',
        },
      ),
    )
    expect(r.code).toBe(1)
    expect(r.out).toContain("src/b.mjs:1-10 copies src/a.mjs:1-10")
  })

  it("an added line that hides code from jscpd with an ignore marker", () => {
    // Built here so this file never carries the marker itself.
    const marker = edge => `/* jscpd:${"ignore"}-${edge} */\n`
    const r = check(
      repo(
        { "src/a.mjs": BLOCK },
        { "src/b.mjs": `${marker("start")}${BLOCK}${marker("end")}` },
      ),
    )
    expect(r.code).toBe(1)
    expect(r.out).toMatch(
      /^::error file=src\/b\.mjs,line=1::.*jscpd ignore marker/m,
    )
  })
})

describe("a copy already on the base never fails", () => {
  const base = { "src/a.mjs": LONG, "src/b.mjs": LONG, "src/c.mjs": OTHER }

  it("when the pull request changes something else", () => {
    const r = check(repo(base, { "src/d.mjs": BLOCK }))
    expect(r).toEqual({ code: 0, out: expect.stringMatching(PASSED) })
  })

  it("when the pull request edits one line inside it", () => {
    const edited = LONG.split("\n")
    edited[14] = '  out.push("one line changed")'
    const r = check(repo(base, { "src/b.mjs": edited.join("\n") }))
    expect(r).toEqual({ code: 0, out: expect.stringMatching(PASSED) })
  })

  it("when the pull request adds lines above it", () => {
    const r = check(
      repo(base, { "src/b.mjs": `// moved down by a comment\n\n${LONG}` }),
    )
    expect(r).toEqual({ code: 0, out: expect.stringMatching(PASSED) })
  })

  it("when the pull request moves one of the two files", () => {
    const r = check(
      repo(base, cwd => {
        mkdirSync(join(cwd, "lib"))
        git(cwd, "mv", "src/b.mjs", "lib/moved.mjs")
      }),
    )
    expect(r).toEqual({ code: 0, out: expect.stringMatching(PASSED) })
  })
})

describe("what the check leaves out", () => {
  it("a file .gitattributes marks linguist-generated", () => {
    const r = check(
      repo(
        { "src/a.mjs": BLOCK },
        {
          "gen/out.mjs": BLOCK,
          ".gitattributes": "gen/** linguist-generated\n",
        },
      ),
    )
    expect(r).toEqual({ code: 0, out: expect.stringMatching(PASSED) })
  })

  test.each([
    "specs/1-x/a.mjs",
    ".specify/scripts/a.mjs",
    "test/fixtures/a.mjs",
    "src/__snapshots__/a.mjs",
    "public/a.mjs",
    "types/a.d.ts",
    "vendor/a.min.js",
    "docs/a.md",
    "data/a.json",
  ])("%s, which is not code the repo wrote by hand", file => {
    const r = check(repo({ "src/a.mjs": BLOCK }, { [file]: BLOCK }))
    expect(r).toEqual({ code: 0, out: expect.stringMatching(PASSED) })
  })

  it("a repo with no code files", () => {
    const r = check(repo({ "docs/a.md": BLOCK }, { "docs/b.md": BLOCK }))
    expect(r).toEqual({
      code: 0,
      out: expect.stringMatching(/^No code files to check\.$/m),
    })
  })
})

describe("when it does not run", () => {
  const copied = () => repo({ "src/a.mjs": BLOCK }, { "src/b.mjs": BLOCK })

  it("a push skips, and never starts jscpd", () => {
    const r = check(copied(), { event: "push", bin: CRASH })
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/only on a pull request/)
  })

  it("a checkout with no base commit skips", () => {
    const r = check(repo({ "src/a.mjs": BLOCK }, {}, { merge: false }), {
      bin: CRASH,
    })
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/no base commit/i)
  })

  it("a jscpd that fails is a failed check, with what it printed", () => {
    const r = check(copied(), { bin: CRASH })
    expect(r.code).toBe(1)
    expect(r.out).toMatch(/^::error::jscpd did not run/m)
    expect(r.out).toContain("jscpd blew up")
    expect(r.out).not.toMatch(PASSED)
  })
})
