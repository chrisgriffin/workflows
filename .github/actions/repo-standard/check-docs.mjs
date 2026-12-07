#!/usr/bin/env node
/**
 * Hold a checkout's docs/ to the fleet standard (ops#1074), run in the
 * caller's checkout by this action:
 *
 *   OWED="adr-index architecture" EVENT=pull_request node check-docs.mjs
 *
 * OWED is the space-separated templates the checkout owes (any key of
 * docs.mjs's PATHS); EVENT is the GitHub event name, `pull_request` enabling
 * the directory check. Prints one `::error file=…::` line per failure and
 * exits 1 on any.
 */
import { execFileSync } from "node:child_process"
import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { BLOCK, hash, manifest, read, skeleton } from "./docs.mjs"

const MANIFEST = manifest()
const errors = []
const fail = (file, msg) => errors.push(`::error file=${file}::${msg}`)
const SYNC =
  "re-sync docs/ from the fleet templates (chrisgriffin/workflows .github/actions/repo-standard/sync-docs.mjs, run against this checkout)"
// Frontmatter and fenced code are not prose: skip both.
const split = text => {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/)
  const front = {}
  for (const l of (m ? m[1] : "").split("\n")) {
    const kv = l.match(/^([\w-]+):\s*(.*)$/)
    if (kv) front[kv[1]] = kv[2].replace(/^["']|["']$/g, "")
  }
  let fenced = false
  const lines = (m ? text.slice(m[0].length) : text).split("\n").filter(l => {
    if (/^\s*(```|~~~)/.test(l)) return ((fenced = !fenced), false)
    return !fenced
  })
  return { front: m ? front : null, lines }
}
const walk = dir =>
  readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  )
const files = existsSync("docs") ? walk("docs") : []

for (const doc of (process.env.OWED || "").split(" ").filter(Boolean)) {
  const t = MANIFEST[doc]
  if (!t) {
    errors.push(
      `::error::docs_owed names '${doc}', which is not a fleet doc template (${Object.keys(MANIFEST).join(" ")})`,
    )
    continue
  }
  if (!existsSync(t.path)) {
    fail(
      t.path,
      `missing — this repo owes docs/${doc === "adr-index" ? "adr/README" : doc}.md; ${SYNC}, then fill its slots`,
    )
    continue
  }
  const text = read(t.path)
  if (text.split("\n")[0] !== t.title)
    fail(
      t.path,
      `the first line must be the template title \`${t.title}\` — ${SYNC}`,
    )
  const have = [...text.matchAll(BLOCK)]
  const got = have.map(m => `${m[1]}:${m[2]}`).join(" ")
  const want = t.blocks.map(b => `${b[0]}:${b[1]}`).join(" ")
  if (got !== want)
    fail(t.path, `blocks are [${got}], the template's are [${want}] — ${SYNC}`)
  for (const m of have) {
    const b = t.blocks.find(x => x[0] === m[1] && x[1] === m[2])
    if (!b) continue
    if (b[0] === "fleet" && hash(m[3]) !== b[2])
      fail(
        t.path,
        `fixed block fleet:${b[1]} differs from the fleet template; its words are never edited in a repo — ${SYNC}`,
      )
    if (
      b[0] === "slot" &&
      (!m[3].trim() || m[3].trim().startsWith("TODO(slot):"))
    )
      fail(
        t.path,
        `slot:${b[1]} is not filled in — replace its TODO(slot) prompt with this repo's facts`,
      )
  }
  // Everything outside a slot is the template's, headings between
  // blocks included: compared with every slot emptied.
  if (text.includes("<!-- unsorted -->"))
    fail(
      t.path,
      "an unsorted block holds text the docs sync could not place — fold it into a slot, or delete it",
    )
  else if (got === want && hash(skeleton(text)) !== t.skeleton)
    fail(
      t.path,
      `text outside the slots differs from the template (a heading or line between blocks) — ${SYNC}`,
    )
}

for (const f of files) {
  const rel = f.split("/").slice(1).join("/")
  if (/\d{4}-\d{2}-\d{2}/.test(rel))
    fail(
      f,
      "a dated file lives under docs/ — generated output and one-off reports go outside docs/ (gitignored if regenerable), a live doc drops the date from its name",
    )
  if (!f.endsWith(".md")) continue
  const name = f.split("/").pop()
  const adr = f.startsWith("docs/adr/") && name !== "README.md"
  const { front, lines } = split(read(f))
  if (adr) {
    const n = name.match(/^ADR-(\d{3})-[a-z0-9]+(-[a-z0-9]+)*\.md$/)
    if (!n) {
      fail(f, "an ADR is named ADR-NNN-<kebab-slug>.md")
      continue
    }
    if (!front)
      fail(f, "an ADR opens with YAML frontmatter carrying status and date")
    else {
      if (
        !["proposed", "accepted", "superseded", "deprecated"].includes(
          front.status,
        )
      )
        fail(
          f,
          "frontmatter status is one of proposed, accepted, superseded, deprecated",
        )
      if (!/^\d{4}-\d{2}-\d{2}$/.test(front.date || ""))
        fail(f, "frontmatter date is YYYY-MM-DD")
      if (
        front.status === "superseded" &&
        !/^ADR-\d{3}$/.test(front["superseded-by"] || "")
      )
        fail(
          f,
          "a superseded ADR names its successor: superseded-by: ADR-NNN (no successor ADR means deprecated)",
        )
    }
    const first = lines.find(l => l.trim())
    if (!first || !first.startsWith(`# ADR-${n[1]}: `))
      fail(
        f,
        `the title is \`# ADR-${n[1]}: <title>\`, its number matching the filename`,
      )
    const h2 = lines.map(
      l => (l.match(/^## (Context|Decision|Consequences)( — .+)?$/) || [])[1],
    )
    const at = ["Context", "Decision", "Consequences"].map(h => h2.indexOf(h))
    if (at.includes(-1) || at[0] > at[1] || at[1] > at[2])
      fail(
        f,
        "an ADR has the sections ## Context, ## Decision and ## Consequences (each may take a ` — subtitle`), in that order, others between them allowed",
      )
    continue
  }
  if (name !== "README.md" && !/^[a-z0-9]+(-[a-z0-9]+)*\.md$/.test(name))
    fail(f, "a doc's filename is lower-case kebab-case")
  const first = lines.find(l => l.trim())
  if (!first || !first.startsWith("# "))
    fail(f, "a doc opens with its one `# ` title")
  if (lines.filter(l => l.startsWith("# ")).length > 1)
    fail(f, "a doc has exactly one `# ` title; the rest are `##` and below")
  const prov = lines.find(l =>
    /^(Moved|Ported|Mirrored|Copied) (here|from|to)\b/.test(l),
  )
  if (prov)
    fail(
      f,
      `"${prov.slice(0, 60)}" is a provenance note — where text came from is git history, not doc content`,
    )
}

// ops#1088: docs/architecture.md is living documentation. A PR that
// adds, removes or renames a directory changes what that doc
// describes, so it changes the doc too. Tests, fixtures, docs, public
// assets (ops#1360), specs, recaps and dot-directories (bar .github)
// are not structure.
// Pull requests only: `HEAD^1` is the base there (fetch-depth 2).
if (
  process.env.EVENT === "pull_request" &&
  (process.env.OWED || "").split(" ").includes("architecture")
) {
  const git = (...a) =>
    execFileSync("git", a, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
  let base = ""
  try {
    base = git("rev-parse", "--verify", "-q", "HEAD^1").trim()
  } catch {
    // No base commit: nothing to compare.
  }
  if (base) {
    const SKIP =
      /(^|\/)(__tests__|__snapshots__|tests?|fixtures|docs|specs|recaps|public|node_modules)(\/|$)|(^|\/)\.(?!github(\/|$))/
    const dirs = ref =>
      new Set(
        git("ls-tree", "-r", "-d", "--name-only", ref)
          .split("\n")
          .filter(d => d && !SKIP.test(d)),
      )
    const before = dirs(base)
    const after = dirs("HEAD")
    const added = [...after].filter(d => !before.has(d))
    const removed = [...before].filter(d => !after.has(d))
    const touched = git("diff", "--name-only", base, "HEAD")
      .split("\n")
      .includes("docs/architecture.md")
    if ((added.length || removed.length) && !touched) {
      const what = [
        added.length && `added: ${added.join(", ")}`,
        removed.length && `removed: ${removed.join(", ")}`,
      ]
        .filter(Boolean)
        .join("; ")
      fail(
        "docs/architecture.md",
        `this PR changes the directory structure (${what}) — update docs/architecture.md to match in the same PR`,
      )
    }
  }
}

for (const e of errors) console.log(e)
if (errors.length) process.exit(1)
console.log(
  `docs/ matches the fleet standard (${files.length} files; owes: ${process.env.OWED || "nothing templated"}).`,
)
