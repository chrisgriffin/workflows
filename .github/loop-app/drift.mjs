#!/usr/bin/env node
// #185: holds permissions.json, the loop App installation's grant written
// once, to the installation's live permissions. Exit 1 names each
// difference; 2 is a usage error. With `--live <file>` it reads them from a
// file; otherwise it signs the App's JWT and asks GitHub for OWNER's
// installation, the one the mints take (`owner:`). `--list <file>` reads
// the list from a file, so a PR's list is data to the base branch's script.
//   node drift.mjs [--list <file>] [--live <file>]
import { createSign } from "node:crypto"
import { readFileSync } from "node:fs"
import { parseArgs } from "node:util"

/** One line per permission the list and the live grant disagree on. Pure. */
function driftFindings(list, live) {
  const names = [...new Set([...Object.keys(list), ...Object.keys(live)])]
  return names.sort().flatMap(n => {
    if (list[n] === live[n]) return []
    if (!(n in list)) return [`${n}: ${live[n]} is granted but not in the list`]
    if (!(n in live)) return [`${n}: ${list[n]} is listed but not granted`]
    return [
      `${n}: the list says ${list[n]}, the installation grants ${live[n]}`,
    ]
  })
}

const b64url = s => Buffer.from(s).toString("base64url")

/** The App's JWT: ten minutes, backdated a minute for clock skew. */
function appJwt(appId, key) {
  const now = Math.floor(Date.now() / 1000)
  const body = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify({ iat: now - 60, exp: now + 540, iss: appId }))}`
  const sig = createSign("RSA-SHA256").update(body).sign(key, "base64url")
  return `${body}.${sig}`
}

async function livePermissions() {
  const {
    LOOP_APP_ID: id,
    LOOP_APP_PRIVATE_KEY: key,
    OWNER: owner,
  } = process.env
  if (!id || !key || !owner) {
    console.error(
      "drift.mjs: set LOOP_APP_ID, LOOP_APP_PRIVATE_KEY and OWNER, or pass --live <file>",
    )
    process.exit(2)
  }
  const res = await fetch(
    `https://api.github.com/users/${owner}/installation`,
    {
      headers: {
        Authorization: `Bearer ${appJwt(id, key)}`,
        Accept: "application/vnd.github+json",
      },
    },
  )
  if (!res.ok) {
    console.error(`drift.mjs: GET /users/${owner}/installation: ${res.status}`)
    process.exit(1)
  }
  return (await res.json()).permissions
}

const { values } = parseArgs({
  options: { list: { type: "string" }, live: { type: "string" } },
})
const LIST = JSON.parse(
  readFileSync(
    values.list ?? new URL("permissions.json", import.meta.url),
    "utf8",
  ),
)
const live = values.live
  ? JSON.parse(readFileSync(values.live, "utf8"))
  : await livePermissions()
const findings = driftFindings(LIST, live)
if (findings.length) {
  for (const f of findings) console.log(`::error::${f}`)
  console.log(
    "Fix .github/loop-app/permissions.json, or the installation, so they match.",
  )
  process.exit(1)
}
console.log(
  "The installation's permissions match .github/loop-app/permissions.json.",
)
