/**
 * A throwaway directory for a test file, removed when that file's tests end.
 * One home for the tmp helper the test files that build git repos share.
 */
const { mkdtempSync, rmSync } = require("fs")
const { tmpdir } = require("os")
const { join } = require("path")

const made = []
afterAll(() => made.forEach(d => rmSync(d, { recursive: true, force: true })))

/** A new directory under the system tmp, its name starting with `prefix`. */
function tmp(prefix) {
  const d = mkdtempSync(join(tmpdir(), prefix))
  made.push(d)
  return d
}

module.exports = { tmp }
