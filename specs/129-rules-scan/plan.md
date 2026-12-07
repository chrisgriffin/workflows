# Plan

- `check-rules.mjs`, a file of the action like its other checks, reads `rules.json` and the `PATHS` env. It walks each directory for `*.md`, normalizes whitespace, and fails a scanned doc that is not a rule's home but matches its pattern. It also fails a home in the checkout that lacks its section or its wording, and a named path that does not exist. Empty `PATHS` passes and says so.
- `action.yml` adds a `rules-scan` input and a `Check restated rules` step, passing the input as env and never into the shell. `_reusable-node-ci.yml` adds `rules_scan` and passes it through. README names the input.
- `rules.json`: the drifted section name becomes `Channels`.

## Surfaces touched

- contract: one new optional input on the action and the CI body. Empty by default, so no caller's run changes until its stub passes paths. The operator PR that deletes its own copy of the rules passes its trees, and merges after this.
- cost: none. One `node` step of a few milliseconds per CI run.
