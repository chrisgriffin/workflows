/**
 * One reusable workflow's file, read and parsed: the one home for the path
 * join and the YAML load every workflow suite starts with, and for reading a
 * job's `if:` as the runner does.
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

const lowercase = value =>
  typeof value === "string"
    ? value.toLowerCase()
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.entries(value).map(([k, v]) => [k, lowercase(v)]),
        )
      : value

/**
 * Whether the `if:` `expression` holds for `github` and `inputs`, run as
 * JavaScript: it may use only ==, !=, !, && and || over their fields, quoted
 * strings and true. GitHub compares strings ignoring case, so every string is
 * lowercased first, and reads a field of a missing object as null.
 */
function holds(expression, github, inputs = {}) {
  const js = expression
    .replace(/'[^']*'/g, literal => literal.toLowerCase())
    .replace(/(?<=\w)\.(?=\w+(?![^']*'(?:[^']*'[^']*')*[^']*$))/g, "?.")
    .replace(/!=/g, "!==")
    .replace(/([^!=])==/g, "$1===")
  return Boolean(
    new Function("github", "inputs", `return ${js}`)(
      lowercase(github),
      lowercase(inputs),
    ),
  )
}

module.exports = { readWorkflow, holds }
