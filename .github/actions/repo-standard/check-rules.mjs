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
 * home has its `## <section>` heading and states it. A named path that does
 * not exist fails, so a rename cannot turn the scan off. No PATHS passes:
 * `check-claude-md.mjs` already holds CLAUDE.md to the same rules.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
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
  console.log("No rules_scan passed; only CLAUDE.md is held to the rules.")
  process.exit(0)
}

const errors = []
const fail = (file, msg) =>
  errors.push(file ? `::error file=${file}::${msg}` : `::error::${msg}`)
const posix = p => p.split(sep).join("/")

const walk = dir =>
  readdirSync(dir).flatMap(entry => {
    const path = join(dir, entry)
    return statSync(path).isDirectory()
      ? walk(path)
      : path.endsWith(".md")
        ? [path]
        : []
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

for (const r of RULES) {
  const marker = new RegExp(r.pattern, r.flags)
  if (existsSync(r.home)) {
    const home = read(r.home)
    if (!home.includes(`## ${r.section}`))
      fail(r.home, `has no "## ${r.section}", the home of "${r.name}".`)
    else if (!marker.test(home))
      fail(r.home, `§ ${r.section} no longer states "${r.name}".`)
  }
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
