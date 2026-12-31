/**
 * @jest-environment node
 *
 * What `package-lock.json` installs. jest still asks for a glob the
 * advisories cover, so the `overrides` in `package.json` lift it; Dependabot
 * cannot, and its security run fails while one is installed (#223).
 */
const { readFileSync } = require("fs")
const { join } = require("path")

const lock = JSON.parse(
  readFileSync(join(__dirname, "..", "package-lock.json"), "utf8"),
)
const installed = name =>
  Object.entries(lock.packages)
    .filter(
      ([path]) =>
        path === `node_modules/${name}` ||
        path.endsWith(`/node_modules/${name}`),
    )
    .map(([path, { version }]) => ({ path, version }))
const below = (version, floor) => {
  const [a, b] = [version, floor].map(v => v.split(".").map(Number))
  const i = a.findIndex((n, k) => n !== b[k])
  return i !== -1 && a[i] < b[i]
}

test("no installed glob is below 15.0.14, the lowest the advisories leave alone (#223)", () => {
  const globs = installed("glob")
  expect(globs.length).toBeGreaterThan(0)
  expect(globs.filter(({ version }) => below(version, "15.0.14"))).toEqual([])
})
