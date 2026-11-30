# Plan

Add `CLAUDE.md`: the H1 `# Claude Instructions — workflows`, what the repo is,
the how-it-works pointer to `README.md`, the one shared fleet-rules pointer
line, then `## Verify gate` (`npm run verify`, and what `build / ci` adds),
`## Integration branch` (`develop`; `release/next` cuts the release; no
hand-bump outside a hotfix) and `## Repo rules` (stubs here call `@develop`;
GitHub-owned actions are SHA-pinned). Each line restates nothing the fleet's
`build.md` or `_conventions.md` already says.

## Surfaces touched

- `CLAUDE.md` (new file). No workflow, test or package change.
