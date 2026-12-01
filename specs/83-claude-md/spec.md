# Spec: a CLAUDE.md in the fleet's shared shape

Issue: [#83](https://github.com/chrisgriffin/workflows/issues/83)

## Success Criteria

- **Runnable:** `head -1 CLAUDE.md && grep -c 'this file never restates them' CLAUDE.md` prints `# Claude Instructions — workflows` then `1` (on `develop`: `head: CLAUDE.md: No such file or directory` and grep's error).
- The sections run in the shared order: `## Verify gate`, `## Integration branch`, `## Repo rules`, then the repo's own.
- The repo's verify gate is green.
