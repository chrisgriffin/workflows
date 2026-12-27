#!/usr/bin/env node
/**
 * Hold a caller's `.github/workflows/` to thin stubs, run in its checkout by
 * this action:
 *
 *   BESPOKE="figma-sync.yml" ENFORCE=true node check-workflows.mjs
 *
 * Everything the fleet does (CI, releases, publishing, deploy previews, Pages,
 * snapshots) is a body in this repo that a repo switches on with a stub and
 * configures with inputs. So every job in every workflow file here must be a
 * `uses:` call on one of this repo's `_reusable-*.yml` bodies, or run nothing
 * but this repo's actions, for work whose sign-in must name the caller's own
 * file (`vscode-publish`, #205). A job with any other step, or calling
 * anything else, fails. A file whose work
 * is unique to the repo is listed in BESPOKE (the stub's `bespoke_workflows`
 * input, which ops's fleet registry holds with the reason), and is skipped;
 * `*` skips every file, for the operator itself. A listed file that does not
 * exist fails, so the list cannot outlive what it excused.
 *
 * Warning only until the caller sets ENFORCE (the stub's `enforce_stubs`
 * input) to `true`: every caller calls this at @develop, so a failing check
 * would turn each one's gate red the moment it merged, before any had moved
 * its own workflows onto bodies. Unenforced, each finding is a `::warning`
 * and the step passes; a caller turns it on in the PR that clears them.
 *
 * Read by line, not parsed: the action imports only Node's built-ins. The
 * fleet's YAML is Prettier's, two spaces a level, so a job is a key two
 * spaces in under `jobs:` and its keys are four in. A file whose jobs are not
 * laid out that way fails, never passes unread.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

const DIR = ".github/workflows"
const BODY =
  /^chrisgriffin\/workflows\/\.github\/workflows\/_reusable-[\w-]+\.ya?ml@/
const ACTION = /^chrisgriffin\/workflows\/\.github\/actions\/[\w-]+@/
const bespoke = (process.env.BESPOKE || "").split(/\s+/).filter(Boolean)
const enforce = process.env.ENFORCE === "true"
const level = enforce ? "error" : "warning"
if (bespoke.includes("*")) {
  console.log("bespoke_workflows is *: every workflow file is the repo's own.")
  process.exit(0)
}

const files = existsSync(DIR)
  ? readdirSync(DIR).filter(f => /\.ya?ml$/.test(f))
  : []
const errors = []
const fail = (file, msg) =>
  errors.push(`::${level} file=${DIR}/${file}::${file}: ${msg}`)

for (const name of bespoke)
  if (!files.includes(name))
    fail(name, "is listed in bespoke_workflows but is not in the repo.")

/**
 * Each job's own keys (four spaces in), by job id, or null if unreadable.
 * `foreign` counts the steps that are not a `uses:` on one of our actions.
 */
function jobs(text) {
  const lines = text.split("\n")
  const start = lines.findIndex(l => /^jobs:\s*(#.*)?$/.test(l))
  if (start < 0) return null
  const out = {}
  let job = null
  let under = ""
  for (const line of lines.slice(start + 1)) {
    if (!line.trim() || /^\s*#/.test(line)) continue
    if (/^\S/.test(line)) break
    const id = line.match(/^ {2}([\w-]+):\s*(#.*)?$/)
    if (id) {
      job = out[id[1]] = { foreign: 0 }
      continue
    }
    if (!job) return null
    const key = line.match(/^ {4}([\w-]+):\s*(.*)$/)
    if (key) {
      under = key[1]
      job[under] = key[2].replace(/\s+#.*$/, "").trim()
    }
    if (under !== "steps") continue
    // A step opens with a dash six spaces in; its other keys are eight in.
    if (/^ {6}- /.test(line)) job.foreign++
    const uses = line.match(/^ {6}(?:- | {2})uses:\s*(\S+)/)
    if (uses && ACTION.test(uses[1])) {
      job.foreign--
      job.ours = true
    }
  }
  return Object.keys(out).length ? out : null
}

const HOW =
  "Make it a `uses:` stub on a chrisgriffin/workflows `_reusable-*.yml` body, configured with inputs, adding the input there if the body lacks it, or, for a publish that must sign in as this file, a job whose every step is a chrisgriffin/workflows action; only work unique to this repo is listed in bespoke_workflows, with its reason in ops's fleet/registry.json."
for (const file of files) {
  if (bespoke.includes(file)) continue
  const found = jobs(readFileSync(join(DIR, file), "utf8"))
  if (!found) {
    fail(
      file,
      `its jobs are not laid out two spaces a level under jobs:. ${HOW}`,
    )
    continue
  }
  for (const [id, keys] of Object.entries(found)) {
    if ("steps" in keys) {
      if (!keys.ours || keys.foreign)
        fail(file, `job \`${id}\` runs its own steps. ${HOW}`)
      else if (!keys["timeout-minutes"])
        fail(
          file,
          `job \`${id}\` sets no timeout-minutes, so a hung step would run for GitHub's six hours.`,
        )
    } else if (!BODY.test(keys.uses || ""))
      fail(
        file,
        `job \`${id}\` calls \`${keys.uses || "nothing"}\`, not a chrisgriffin/workflows body. ${HOW}`,
      )
  }
}

if (errors.length) {
  for (const e of errors) console.log(e)
  if (enforce) process.exit(1)
  console.log(
    `${errors.length} workflow finding(s), warning only: set enforce_stubs: true in the CI stub once they are cleared.`,
  )
  process.exit(0)
}
console.log(
  `${files.length} workflow file(s): every job a stub${bespoke.length ? `, ${bespoke.join(" ")} the repo's own` : ""}.`,
)
