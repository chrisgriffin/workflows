/**
 * One reusable workflow's file, read and parsed: the one home for the path
 * join and the YAML load every workflow suite starts with.
 */
const { readFileSync } = require("fs")
const { join } = require("path")
const yaml = require("js-yaml")

/** `name` under `.github/workflows/`: its path, its text and its parsed YAML. */
function readWorkflow(name) {
  const path = join(__dirname, "..", ".github", "workflows", name)
  const text = readFileSync(path, "utf8")
  return { path, text, doc: yaml.load(text) }
}

module.exports = { readWorkflow }
