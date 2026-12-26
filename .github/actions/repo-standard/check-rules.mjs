#!/usr/bin/env node
/**
 * Hold the docs a caller names to the fleet's rules (`rules.json`, ops#1286),
 * run in the caller's checkout by this action:
 *
 *   PATHS="shared/agents prompts CLAUDE.md" node check-rules.mjs
 *
 * Each rule is stated once, in its home doc; every other doc points at it,
 * because each copy drifts on its own. PATHS are files, or directories
 * scanned for `*.md`. A scanned doc that is not a rule's home and matches
 * its pattern fails. A rule whose home is in this checkout fails unless the
 * home has its `## <section>` heading line and states it; in a checkout
 * holding any home, a home missing from a scanned path fails too, since
 * deleting or moving it is how a rule loses its one statement. A named path that does not exist fails, so a
 * rename cannot turn the scan off. A link inside a scanned directory is
 * skipped, never followed. No PATHS passes: only `check-claude-md.mjs`
 * then holds CLAUDE.md to the rules, and only when the caller budgets it.
 */
import {
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs"
import { dirname, join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

const RULES = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "rules.json"),
    "utf8",
  ),
)
const paths = (process.env.PATHS || "").split(/\s+/).filter(Boolean)
if (!paths.length) {
  console.log(
    "No rules_scan passed; CLAUDE.md is held to the rules only if it is budgeted.",
  )
  process.exit(0)
}

const errors = []
const fail = (file, msg) =>
  errors.push(file ? `::error file=${file}::${msg}` : `::error::${msg}`)
const posix = p => p.split(sep).join("/")

// lstat, never stat: a link is not followed, so a dangling one cannot throw
// and a loop cannot recurse. It is named, not read.
const walk = dir =>
  readdirSync(dir).flatMap(entry => {
    const path = join(dir, entry)
    const st = lstatSync(path)
    if (st.isSymbolicLink()) {
      console.log(`skipped ${posix(path)}: a link, not followed`)
      return []
    }
    return st.isDirectory() ? walk(path) : path.endsWith(".md") ? [path] : []
  })

const docs = new Set()
for (const p of paths) {
  if (!existsSync(p)) {
    fail(null, `rules_scan names ${p}, which is not in this checkout.`)
    continue
  }
  for (const f of statSync(p).isDirectory() ? walk(p) : [p])
    docs.add(posix(relative(".", f)))
}

// Whitespace is normalized because a phrase wraps across lines.
const read = f => readFileSync(f, "utf8").replace(/\s+/g, " ")
const scanned = [...docs].sort().map(f => [f, read(f)])
// A path a scan covers: a named file, or anything under a named directory.
const scannedPath = f =>
  paths.some(p => {
    const q = posix(relative(".", p))
    return f === q || q === "" || f.startsWith(`${q}/`)
  })

// The checkout holds the homes (it is ops) when any rule's home is in it.
// Only then is a missing one gone: a caller scanning its root, or an
// ancestor of the homes, never had them.
const homesHere = RULES.some(r => existsSync(r.home))

for (const r of RULES) {
  // `g` or `y` would carry lastIndex from one doc to the next.
  const marker = new RegExp(r.pattern, (r.flags || "").replace(/[gy]/g, ""))
  if (existsSync(r.home)) {
    const lines = readFileSync(r.home, "utf8").split("\n")
    const heading = l => l.trimEnd() === `## ${r.section}`
    // The heading is left out: one that matches its own pattern would
    // otherwise state the rule after its body is gone.
    const body = lines
      .filter(l => !heading(l))
      .join(" ")
      .replace(/\s+/g, " ")
    if (!lines.some(heading))
      fail(r.home, `has no "## ${r.section}" line, the home of "${r.name}".`)
    else if (!marker.test(body))
      fail(r.home, `§ ${r.section} no longer states "${r.name}".`)
  } else if (homesHere && scannedPath(r.home))
    fail(
      r.home,
      `is gone, and it is the home of "${r.name}": restore it, or move the rule's home in rules.json.`,
    )
  for (const [f, text] of scanned)
    if (f !== r.home && marker.test(text))
      fail(
        f,
        `restates "${r.name}", whose one home is chrisgriffin/ops ${r.home}. Replace it with a pointer (ops#1286).`,
      )
}

for (const e of errors) console.log(e)
if (errors.length) process.exit(1)
console.log(
  `${scanned.length} doc(s) under ${paths.join(" ")} restate none of the ${RULES.length} rules.`,
)
