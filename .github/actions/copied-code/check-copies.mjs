#!/usr/bin/env node
/**
 * Fail a pull request that adds a copy of code the repo already has (#169),
 * run in the caller's checkout by this action:
 *
 *   EVENT=pull_request node check-copies.mjs
 *
 * jscpd, pinned, scans every code file git tracks. A copy fails only when
 * the pull request adds it: at least half the lines of one side are lines
 * the pull request adds, read from `git diff HEAD^1 HEAD` (the checkout is
 * the pull request's merge commit, and its first parent is the base). A copy
 * already on the base passes, with an edit inside it or a moved file too, so
 * no repo clears what it carries before this runs.
 *
 * Code is .js .mjs .cjs .jsx .ts .tsx .css .scss .sh .zsh .py, outside
 * specs/, .specify/, fixtures/, __snapshots__/ and public/, less *.d.ts,
 * *.min.* and any file .gitattributes marks `linguist-generated`. Nothing
 * else in a repo loosens the check: its own .jscpd.json is not read, and an
 * added line with a jscpd ignore marker fails.
 *
 * Prints one `::error file=…,line=…::` line per finding and exits 1 on any.
 * An EVENT other than `pull_request`, or no base commit, checks nothing.
 */
import { execFileSync, spawnSync } from "node:child_process"
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, relative, sep } from "node:path"

// The one place this action's jscpd version is written.
const JSCPD = "5.4.3"
const CODE = /\.(js|mjs|cjs|jsx|ts|tsx|css|scss|sh|zsh|py)$/
const NOT_CODE =
  /^(specs|\.specify)\/|(^|\/)(fixtures|__snapshots__|public)\/|\.d\.ts$|\.min\.[^/]+$/
// Written so this file does not carry the marker it looks for.
const MARKER = /jscpd:ignore-(start|end)/
const BUFFER = 256 * 1024 * 1024

const git = (args, input) =>
  execFileSync("git", args, {
    encoding: "utf8",
    input,
    maxBuffer: BUFFER,
    stdio: ["pipe", "pipe", "ignore"],
  })

if (process.env.EVENT !== "pull_request") {
  console.log("The copied-code check runs only on a pull request.")
  process.exit(0)
}
try {
  git(["rev-parse", "--verify", "-q", "HEAD^1"])
} catch {
  console.log("No base commit to compare with: nothing checked.")
  process.exit(0)
}

/** Every tracked code file, less the ones .gitattributes calls generated. */
function codeFiles() {
  const tracked = git(["ls-files", "-z"])
    .split("\0")
    .filter(f => CODE.test(f) && !NOT_CODE.test(f))
  if (!tracked.length) return tracked
  // `check-attr -z` answers path, attribute and value, each NUL-ended.
  const answer = git(
    ["check-attr", "-z", "--stdin", "linguist-generated"],
    `${tracked.join("\0")}\0`,
  ).split("\0")
  const generated = new Set()
  for (let i = 0; i + 2 < answer.length; i += 3)
    if (["set", "true"].includes(answer[i + 2])) generated.add(answer[i])
  return tracked.filter(f => !generated.has(f))
}

/**
 * The lines the pull request adds, as `path → line number → text`, read from
 * a zero-context diff. A hunk's counts say how many lines follow it, so an
 * added line that itself starts `+++ ` or `@@` is never read as a header. A
 * moved file adds nothing: git reports it as a rename.
 */
function addedLines(diff) {
  const added = new Map()
  let file = null
  let line = 0
  let minus = 0
  let plus = 0
  for (const l of diff.split("\n")) {
    if (minus && l.startsWith("-")) minus--
    else if (plus && l.startsWith("+")) {
      added.get(file)?.set(line++, l.slice(1))
      plus--
    } else if (l.startsWith("+++ ")) {
      // git ends a path that has a space with a tab.
      file = l === "+++ /dev/null" ? null : l.slice(6).replace(/\t$/, "")
      if (file !== null && !added.has(file)) added.set(file, new Map())
    } else {
      const hunk = l.match(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/)
      if (!hunk) continue
      minus = Number(hunk[1] ?? 1)
      line = Number(hunk[2])
      plus = Number(hunk[3] ?? 1)
    }
  }
  return added
}

/** jscpd's duplicates across `files`. Throws, with what it printed, if it fails. */
function duplicates(files) {
  const out = mkdtempSync(join(tmpdir(), "copied-code-"))
  try {
    // An empty config, so the repo's own .jscpd.json is not read.
    const config = join(out, "jscpd.json")
    writeFileSync(config, "{}\n")
    const run = spawnSync(
      "npx",
      [
        ...["--yes", `jscpd@${JSCPD}`, ...files],
        ...["--config", config, "--reporters", "json", "--output", out],
        ...["--absolute", "--silent"],
      ],
      { encoding: "utf8", maxBuffer: BUFFER },
    )
    if (run.error) throw new Error(run.error.message)
    if (run.status !== 0)
      throw new Error(`exit ${run.status}\n${run.stdout}${run.stderr}`)
    return JSON.parse(readFileSync(join(out, "jscpd-report.json"), "utf8"))
      .duplicates
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
}

const files = codeFiles()
if (!files.length) {
  console.log("No code files to check.")
  process.exit(0)
}
const added = addedLines(
  git([
    ...["-c", "core.quotePath=false", "diff", "--no-color", "--no-ext-diff"],
    ...["--unified=0", "-M", "HEAD^1", "HEAD"],
  ]),
)

let found
try {
  found = duplicates(files)
} catch (e) {
  console.log("::error::jscpd did not run, so no copied code was checked.")
  console.log(e.message)
  process.exit(1)
}

const errors = []
for (const file of files)
  for (const [line, text] of added.get(file) ?? [])
    if (MARKER.test(text))
      errors.push(
        `::error file=${file},line=${line}::A jscpd ignore marker hides this code from the copied-code check. Remove it.`,
      )

const root = realpathSync(".")
/** One side of a duplicate: where it is, and the share of it the PR adds. */
const side = ({ name, start, end }) => {
  const path = relative(root, realpathSync(name)).split(sep).join("/")
  let mine = 0
  for (let n = start; n <= end; n++) if (added.get(path)?.has(n)) mine++
  return {
    at: `${path}:${start}-${end}`,
    path,
    start,
    share: mine / (end - start + 1),
  }
}
for (const d of found) {
  // The side the pull request added more of leads. A tie keeps jscpd's order.
  const [copy, other] = [side(d.firstFile), side(d.secondFile)].sort(
    (a, b) => b.share - a.share,
  )
  if (copy.share >= 0.5)
    errors.push(
      `::error file=${copy.path},line=${copy.start}::${copy.at} copies ${other.at}. Use the one that is there, or move the shared part to one place both import.`,
    )
}

for (const e of errors) console.log(e)
if (errors.length) process.exit(1)
console.log(
  `No copied code added (${files.length} ${files.length === 1 ? "file" : "files"} checked).`,
)
