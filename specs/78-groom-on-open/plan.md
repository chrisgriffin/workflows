# Plan

`_reusable-claude-mention.yml`: let an opened issue through the job guard, add a `groom` output to the detect step (an owner's issue is never a reply without a mention), and add a "Dispatch the groom" step. `test/claude-mention.test.js` pins each.

## Surfaces touched

- `.github/workflows/_reusable-claude-mention.yml`: no `permissions:` or secrets change; the new step uses the existing dispatch token, so no caller's ceiling or `secrets:` list moves. Every stub already triggers on `issues: [opened, ...]`.
- `test/claude-mention.test.js`.
- operator half: its `groom-on-open.yml`, in a separate PR there.
