/**
 * The fleet doc templates under `templates/`, read once for both the check
 * (check-docs.mjs) and the sync that lays them (sync-docs.mjs). A template is
 * fixed blocks (`<!-- fleet:<id> -->`, the same words in every repo) and
 * slots (`<!-- slot:<id> -->`, the repo's own facts).
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const TEMPLATES = join(dirname(fileURLToPath(import.meta.url)), "templates")

/** Where each template lives in a checkout. */
export const PATHS = {
  "adr-index": "docs/adr/README.md",
  architecture: "docs/architecture.md",
  releasing: "docs/releasing.md",
  testing: "docs/testing.md",
}

export const BLOCK =
  /<!-- (fleet|slot):([a-z-]+) -->\n([\s\S]*?)\n<!-- \/\1:\2 -->/g
export const UNSORTED = /<!-- unsorted -->\n([\s\S]*?)\n<!-- \/unsorted -->/

export const read = path => readFileSync(path, "utf8").replace(/\r\n/g, "\n")
export const template = doc => read(join(TEMPLATES, `${doc}.md`))
export const hash = body =>
  createHash("sha256").update(body.trim()).digest("hex")

/** The doc with every slot emptied: what must match the template exactly. */
export const skeleton = text =>
  text
    .replace(BLOCK, (m, kind, _id, body) =>
      kind === "slot" ? m.replace(body, "") : m,
    )
    .split("\n")
    .map(l => l.trim())
    .filter(Boolean)
    .join("\n")

export const blocks = text =>
  [...text.matchAll(BLOCK)].map(m => ({
    whole: m[0],
    kind: m[1],
    id: m[2],
    body: m[3],
  }))

/** Each doc's path, title, skeleton hash and block sequence. */
export function manifest() {
  const out = {}
  for (const [doc, path] of Object.entries(PATHS)) {
    const t = template(doc)
    out[doc] = {
      path,
      title: t.split("\n")[0],
      skeleton: hash(skeleton(t)),
      blocks: blocks(t).map(b =>
        b.kind === "fleet" ? ["fleet", b.id, hash(b.body)] : ["slot", b.id],
      ),
    }
  }
  return out
}
