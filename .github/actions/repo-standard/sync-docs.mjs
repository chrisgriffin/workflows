#!/usr/bin/env node
/**
 * Write the fleet doc templates a repo owes into its checkout (ops#1074):
 *
 *   node .github/actions/repo-standard/sync-docs.mjs <checkout> <doc>...
 *
 * `<doc>` is any key of docs.mjs's PATHS, the same list the repo's CI stub
 * passes as `docs_owed`. A missing doc is written from its template; an
 * existing one is rebuilt from the template with its own slot text kept, so
 * everything outside a slot, headings included, is the template's words. A
 * missing slot arrives holding its TODO prompt. Nothing outside those paths
 * is touched, and a second run changes nothing.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { PATHS, UNSORTED, blocks, read, template } from "./docs.mjs"

/**
 * The template with this repo's slot text in it. A target line that is
 * neither in a slot nor in the template is kept, never dropped, in an
 * `unsorted` block at the end, which the CI check rejects until it is folded
 * into a slot or deleted.
 */
export function apply(target, tmpl) {
  const mine = new Map(
    blocks(target)
      .filter(b => b.kind === "slot")
      .map(b => [b.id, b.body]),
  )
  let text = tmpl
  for (const b of blocks(tmpl)) {
    if (b.kind === "slot" && mine.has(b.id))
      // Function replacements: a repo's own text may contain `$&` or `$'`.
      text = text.replace(b.whole, () =>
        b.whole.replace(b.body, () => mine.get(b.id)),
      )
  }
  // Each template line outside the blocks accounts for one target line; a
  // second copy of a template heading is a stray like any other, and so is
  // the text of a slot the template no longer has.
  const known = new Set(blocks(tmpl).map(b => `${b.kind}:${b.id}`))
  const lines = t => {
    for (const b of blocks(t))
      t = t.replace(b.whole, () =>
        known.has(`${b.kind}:${b.id}`) ? "" : b.body,
      )
    return t
      .split("\n")
      .slice(t.startsWith("# ") ? 1 : 0)
      .map(l => l.trim())
      .filter(Boolean)
  }
  const fixed = new Map()
  for (const l of lines(tmpl)) fixed.set(l, (fixed.get(l) || 0) + 1)
  const stray = lines(target.replace(UNSORTED, "$1")).filter(l => {
    if (!fixed.get(l)) return true
    fixed.set(l, fixed.get(l) - 1)
    return false
  })
  if (stray.length)
    text += `\n<!-- unsorted -->\n\n${stray.join("\n")}\n\n<!-- /unsorted -->\n`
  return text
}

/** Lays each owed doc into `checkout`; returns the paths it wrote. */
export function sync(checkout, owed) {
  const changed = []
  for (const doc of owed) {
    const path = join(checkout, PATHS[doc])
    const tmpl = template(doc)
    const next = existsSync(path) ? apply(read(path), tmpl) : tmpl
    if (existsSync(path) && read(path) === next) continue
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, next)
    changed.push(PATHS[doc])
  }
  return changed
}

if (resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  const [checkout, ...owed] = process.argv.slice(2)
  const unknown = owed.filter(d => !PATHS[d])
  if (!checkout || !owed.length || unknown.length) {
    console.error(
      `usage: sync-docs.mjs <checkout> <doc>... (docs: ${Object.keys(PATHS).join(" ")})`,
    )
    process.exit(2)
  }
  for (const p of sync(checkout, owed)) console.log(`wrote ${p}`)
}
