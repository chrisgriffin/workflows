/**
 * Runs a step's shell with a stub `gh` (and a no-op `sleep`, so a retry's
 * backoff never slows a test) first on PATH, so what a test asserts is what
 * the step does, not what its text says. The stub logs each call's argv and
 * answers it from `answers`, one `{ exit, out }` per call in order, then from
 * `otherwise`: it prints `out` to stderr and exits `exit`.
 */
const { readFileSync, writeFileSync, chmodSync } = require("fs")
const { spawnSync } = require("child_process")
const { join } = require("path")
const { tmp } = require("./tmp")

const answer = a =>
  `printf '%s\\n' ${JSON.stringify(a.out)} >&2; exit ${a.exit}`

function runWithStubGh(
  script,
  env,
  { answers = [], otherwise = { exit: 0, out: "" } } = {},
) {
  const dir = tmp("stub-gh-")
  const calls = join(dir, "calls")
  writeFileSync(calls, "")
  const cases = answers.map((a, i) => `  ${i + 1}) ${answer(a)} ;;`).join("\n")
  writeFileSync(
    join(dir, "gh"),
    `#!/usr/bin/env bash\necho "$*" >> "${calls}"\nn=$(( $(wc -l < "${calls}") ))\ncase "$n" in\n${cases}\nesac\n${answer(otherwise)}\n`,
  )
  writeFileSync(join(dir, "sleep"), "#!/usr/bin/env bash\nexit 0\n")
  chmodSync(join(dir, "gh"), 0o755)
  chmodSync(join(dir, "sleep"), 0o755)
  const r = spawnSync("bash", ["-c", script], {
    env: { PATH: `${dir}:${process.env.PATH}`, ...env },
    encoding: "utf8",
  })
  const lines = readFileSync(calls, "utf8").trim()
  return {
    status: r.status,
    out: r.stdout + r.stderr,
    calls: lines ? lines.split("\n") : [],
  }
}

module.exports = { runWithStubGh }
