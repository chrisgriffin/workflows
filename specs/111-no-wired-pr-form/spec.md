# Spec: Check docs/ no longer holds a repo to a wired pr-form

Issue: chrisgriffin/workflows#111

## Functional requirements

- **FR-1** The `Check docs/` step accepts only `adr-index architecture releasing testing` in `docs_owed`.
- **FR-2** Its inline `MANIFEST` and check carry no wired hook, matching the operator's sources.

## Success criteria

- [x] `_reusable-node-ci.yml`'s `Check docs/` step accepts only the four doc templates in `docs_owed`, and its `MANIFEST` and check carry no wired hook.
- [x] **Runnable:** `npx jest test/node-ci.test.js` passes, and fails if `pr-form` comes back into the `MANIFEST`.
