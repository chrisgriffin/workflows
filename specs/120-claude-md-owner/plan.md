# Plan: Give the owner every CLAUDE.md in CODEOWNERS

## Approach

- `.github/CODEOWNERS`: `CLAUDE.md @chrisgriffin` in its own block. Unanchored, so GitHub matches it at any depth.
- `test/codeowners.test.js`: fails unless that exact rule is there. The root `CLAUDE.md` exists, so the existing path check still holds for it.
- Docs: no doc describes the test's rules here.
- Build minimal: one line and one assertion; no dependency.

## Surfaces touched

- `.github/CODEOWNERS`, `test/codeowners.test.js`.
- No fleet-surface row applies: no workflow trigger or cron, no published surface, no directory added or renamed, no secret.
