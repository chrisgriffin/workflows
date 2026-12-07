/**
 * @jest-environment node
 *
 * `.github/CODEOWNERS` is the list of what waits for the owner: the merge
 * lane holds a passing PR only when it touches a path this file gives
 * @chrisgriffin (#116). So it lists the gate, the release body that posts the
 * `Evaluator` status, the agent permissions, itself and every `CLAUDE.md` (the
 * agent instruction files, #120), and never `*`.
 */
const { readFileSync } = require("fs")
const { execFileSync } = require("child_process")
const { join } = require("path")

const ROOT = join(__dirname, "..")
const rules = text =>
  text
    .split("\n")
    .map(line => line.trim())
    .filter(line => line && !line.startsWith("#"))
    .map(line => {
      const [pattern, ...owners] = line.split(/\s+/)
      return { pattern, owners }
    })
// A rule must name one literal path; `CLAUDE.md` is the one rule left
// unanchored (no leading `/`), so it matches that name at any depth. Any glob
// character (`*`, `?`, `[`, `]`, `!`, `\`) is refused, so no spelling of the
// catch-all (`*`, `**`, `**/*`, `/**/*`, ...) gets through, and neither does
// `/`, whose empty path matches every tracked file.
const notLiteral = pattern =>
  /[*?[\]!\\]/.test(pattern) || pattern.replace(/^\/+|\/+$/g, "") === ""
const RULES = rules(readFileSync(join(ROOT, ".github", "CODEOWNERS"), "utf8"))
const tracked = path =>
  execFileSync("git", ["ls-files", "--", path], { cwd: ROOT, encoding: "utf8" })
    .trim()
    .split("\n")
    .filter(Boolean)

describe(".github/CODEOWNERS", () => {
  it("has rules, each a literal path: no glob, so no catch-all", () => {
    expect(RULES.length).toBeGreaterThan(0)
    expect(RULES.map(r => r.pattern).filter(notLiteral)).toEqual([])
  })

  it.each([
    "*",
    "**",
    "/*",
    "/**",
    "**/*",
    "/**/*",
    "*/**",
    "*.*",
    "/?*",
    "[!x]*",
    "\\*",
    "/.github/**",
    "/",
    "//",
  ])("refuses %p as a rule", pattern => {
    expect(notLiteral(pattern)).toBe(true)
  })

  it("accepts a literal file or directory path", () => {
    expect(notLiteral("/.github/CODEOWNERS")).toBe(false)
    expect(notLiteral("/.github/actions/pr-loop-gate/")).toBe(false)
  })

  it("gives every rule to @chrisgriffin alone", () => {
    for (const { pattern, owners } of RULES) {
      expect({ pattern, owners }).toEqual({
        pattern,
        owners: ["@chrisgriffin"],
      })
    }
  })

  it("gives every CLAUDE.md, at any depth, to the owner (#120)", () => {
    expect(RULES).toContainEqual({
      pattern: "CLAUDE.md",
      owners: ["@chrisgriffin"],
    })
  })

  it("lists itself, so narrowing it further needs the owner", () => {
    expect(RULES.map(r => r.pattern)).toContain("/.github/CODEOWNERS")
  })

  it("lists the gate's body, action and stub", () => {
    expect(RULES.map(r => r.pattern)).toEqual(
      expect.arrayContaining([
        "/.github/workflows/_reusable-evaluator-gate.yml",
        "/.github/actions/pr-loop-gate/",
        "/.github/workflows/evaluator-gate.yml",
      ]),
    )
  })

  it("names only tracked paths, so a rename cannot drop a guard silently", () => {
    for (const { pattern } of RULES) {
      const path = pattern.replace(/^\//, "").replace(/\/$/, "")
      expect({ pattern, tracked: tracked(path).length > 0 }).toEqual({
        pattern,
        tracked: true,
      })
    }
  })

  it("the parser reads a catch-all and a second owner the way the checks need", () => {
    const bad = rules("# c\n* @chrisgriffin\n/a @chrisgriffin @other\n")
    expect(bad).toEqual([
      { pattern: "*", owners: ["@chrisgriffin"] },
      { pattern: "/a", owners: ["@chrisgriffin", "@other"] },
    ])
  })
})
