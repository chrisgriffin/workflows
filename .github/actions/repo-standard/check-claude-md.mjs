#!/usr/bin/env node
/**
 * Budget a checkout's CLAUDE.md (ops#1045), run in the caller's checkout by
 * this action:
 *
 *   BUDGET=8500 node check-claude-md.mjs
 *
 * CLAUDE.md is injected into every session in a repo, so every byte is paid
 * on every run. With a BUDGET (bytes) the file fails when it is over it, when
 * a line other than a Markdown table row is over 400 characters, or when it
 * restates a rule whose one home is the fleet's shared agent docs
 * (`rules.json`, ops#1286). No CLAUDE.md, or no BUDGET, passes.
 */
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const MAX_LINE = 400
const RULES = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "rules.json"),
    "utf8",
  ),
)
const budget = process.env.BUDGET || ""
const errors = []
const fail = msg => errors.push(`::error file=CLAUDE.md::${msg}`)

if (!existsSync("CLAUDE.md")) process.exit(0)
if (!budget) {
  console.log("No claude_md_budget passed; CLAUDE.md is not budgeted here.")
  process.exit(0)
}
if (!/^\d+$/.test(budget)) {
  console.log(
    `::error::claude_md_budget must be a number of bytes, got '${budget}'.`,
  )
  process.exit(1)
}

const bytes = readFileSync("CLAUDE.md")
const size = bytes.length
const limit = Number(budget)
if (size > limit)
  fail(
    `CLAUDE.md is ${size} bytes, ${size - limit} over its ${limit}-byte budget. Cut a rule to one sentence and link the rest, or delete what shared/agents/** already says (ops#1045).`,
  )
const text = bytes.toString("utf8")
const over = text
  .split("\n")
  .map((l, i) => [l, i + 1])
  .filter(([l]) => [...l].length > MAX_LINE && !l.startsWith("|"))
  .map(([, n]) => n)
if (over.length)
  fail(
    `lines over ${MAX_LINE} chars: ${over.join(" ")} - a rule buried in the paragraph defending it. State it once; move the reasoning to docs/.`,
  )
const flat = text.replace(/\s+/g, " ")
for (const r of RULES.filter(r => new RegExp(r.pattern, r.flags).test(flat)))
  fail(
    `restates "${r.name}", whose one home is chrisgriffin/ops ${r.home}. Replace it with a pointer (ops#1286).`,
  )

for (const e of errors) console.log(e)
if (errors.length) process.exit(1)
console.log(`CLAUDE.md ${size}/${limit} bytes, lines within ${MAX_LINE}.`)
