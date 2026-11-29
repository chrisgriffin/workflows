# Spec: dispatch a groom run when an issue is opened

Issue: [#78](https://github.com/chrisgriffin/workflows/issues/78)

## Success Criteria

- An opened issue by an owner, member or collaborator (including cgio-agent) dispatches `groom-on-open.yml` with the target and issue number.
- A comment or an @claude mention behaves as before; cgio-agent still never triggers a reply.
- **Runnable:** `npx jest test/claude-mention.test.js` passes.
