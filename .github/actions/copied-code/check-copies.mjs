#!/usr/bin/env node
/**
 * Fail a pull request that adds a copy of code the repo already has (#169),
 * run in the caller's checkout by this action:
 *
 *   EVENT=pull_request node check-copies.mjs
 *
 * jscpd, pinned, scans every code file HEAD tracks, as HEAD has it: the
 * files are written out of git into a tmp directory, so a repo's gate that
 * deletes or rewrites files in the working tree before this runs changes
 * nothing here. A copy fails only when the pull request adds it: at least
 * half the lines of one side are lines the pull request adds, read from
 * `git diff -w HEAD^1 HEAD` (the checkout is the pull request's merge commit,
 * and its first parent is the base), and that side's text, whitespace aside,
 * is in its file more times than it was on the base. A copy already on the base
 * passes, with an edit inside it, a moved file or a re-indented or re-wrapped
 * block too, so no repo clears what it carries before this runs.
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
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, relative, sep } from "node:path"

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

/**
 * Every code file HEAD tracks, as `path → blob id`, less the ones HEAD's
 * .gitattributes calls generated. Read from HEAD, never the working tree,
 * which the repo's gate may have changed.
 */
function codeFiles() {
  const blobs = new Map()
  for (const entry of git(["ls-tree", "-r", "-z", "HEAD"]).split("\0")) {
    const m = entry.match(/^\d+ blob ([0-9a-f]+)\t(.*)$/s)
    if (m && CODE.test(m[2]) && !NOT_CODE.test(m[2])) blobs.set(m[2], m[1])
  }
  if (!blobs.size) return blobs
  // `check-attr -z` answers path, attribute and value, each NUL-ended.
  const answer = git(
    ["check-attr", "--source", "HEAD", "-z", "--stdin", "linguist-generated"],
    `${[...blobs.keys()].join("\0")}\0`,
  ).split("\0")
  for (let i = 0; i + 2 < answer.length; i += 3)
    if (["set", "true"].includes(answer[i + 2])) blobs.delete(answer[i])
  return blobs
}

/** Write each file as HEAD has it under `dir`, one `cat-file --batch` call. */
function writeTree(blobs, dir) {
  const out = execFileSync("git", ["cat-file", "--batch"], {
    input: `${[...blobs.values()].join("\n")}\n`,
    maxBuffer: BUFFER,
    stdio: ["pipe", "pipe", "ignore"],
  })
  let at = 0
  for (const file of blobs.keys()) {
    // Each answer is `<id> blob <size>\n<content>\n`.
    const nl = out.indexOf(10, at)
    const size = Number(out.toString("latin1", at, nl).split(" ")[2])
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), out.subarray(nl + 1, nl + 1 + size))
    at = nl + 1 + size + 1
  }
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

/**
 * jscpd's duplicates across `files`, run in `cwd`. Throws, with what it
 * printed, if it fails.
 */
function duplicates(files, cwd) {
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
      { cwd, encoding: "utf8", maxBuffer: BUFFER },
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

/** Each renamed file's base path, `new path → old path`. */
function renames() {
  const out = git([
    ...["-c", "core.quotePath=false", "diff", "--no-color", "--no-ext-diff"],
    ...["--name-status", "-z", "-M", "HEAD^1", "HEAD"],
  ]).split("\0")
  const was = new Map()
  for (let i = 0; i < out.length; i++)
    if (/^[RC]\d*$/.test(out[i])) {
      was.set(out[i + 2], out[i + 1])
      i += 2
    } else i++
  return was
}

/** Text with every whitespace character dropped. */
const squash = text => text.replace(/\s+/g, "")

const blobs = codeFiles()
const files = [...blobs.keys()]
if (!files.length) {
  console.log("No code files to check.")
  process.exit(0)
}
// Whitespace-blind, so a re-indented line is not an added one.
const added = addedLines(
  git([
    ...["-c", "core.quotePath=false", "diff", "--no-color", "--no-ext-diff"],
    ...["--unified=0", "--ignore-all-space", "-M", "HEAD^1", "HEAD"],
  ]),
)
const was = renames()

const root = realpathSync(mkdtempSync(join(tmpdir(), "copied-code-tree-")))
let found
try {
  writeTree(blobs, root)
  found = duplicates(files, root)
} catch (e) {
  rmSync(root, { recursive: true, force: true })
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

/** One side of a duplicate: where it is, and the share of it the PR adds. */
const side = ({ name, start, end }) => {
  const path = relative(root, realpathSync(name)).split(sep).join("/")
  let mine = 0
  for (let n = start; n <= end; n++) if (added.get(path)?.has(n)) mine++
  return {
    at: `${path}:${start}-${end}`,
    path,
    start,
    end,
    share: mine / (end - start + 1),
  }
}
/** How many times `part` occurs in `whole`, without overlap. */
const count = (whole, part) => (part ? whole.split(part).length - 1 : 0)
/**
 * Whether this side's own lines, whitespace aside, were already in its file
 * on the base: a block re-indented or re-wrapped by hand or by a formatter.
 * The base file must hold the text as many times as HEAD's file does, so a
 * block pasted again into the file it came from is a new copy, not an old
 * one found where it already was.
 */
function onBase({ path, start, end }) {
  let base
  try {
    base = git(["show", `HEAD^1:${was.get(path) ?? path}`])
  } catch {
    return false
  }
  const head = readFileSync(join(root, path), "utf8")
  const text = squash(
    head
      .split("\n")
      .slice(start - 1, end)
      .join("\n"),
  )
  return count(squash(base), text) >= count(squash(head), text)
}
for (const d of found) {
  // The side the pull request added more of leads. A tie keeps jscpd's order.
  const [copy, other] = [side(d.firstFile), side(d.secondFile)].sort(
    (a, b) => b.share - a.share,
  )
  if (copy.share >= 0.5 && !onBase(copy))
    errors.push(
      `::error file=${copy.path},line=${copy.start}::${copy.at} copies ${other.at}. Use the one that is there, or move the shared part to one place both import.`,
    )
}

rmSync(root, { recursive: true, force: true })
for (const e of errors) console.log(e)
if (errors.length) process.exit(1)
console.log(
  `No copied code added (${files.length} ${files.length === 1 ? "file" : "files"} checked).`,
)
