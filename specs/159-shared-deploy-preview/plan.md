# Plan: Shared deploy-preview body for every Netlify site

chrisgriffin.io's `deploy-preview.yml` moves here whole: its `on:` becomes `workflow_call` with `site` and the two secrets, and the link's host reads `$SITE` for `chrisgriffin-io`. The wait step reads the built commit from an `X-Commit-Ref` header, which a caller's site must serve; the README's caller section says so. Without `RELEASE_PR_TOKEN` the release PR's job skips with a notice.

## Surfaces touched

- `README.md` — the new body in the list of reusable workflows.
- Callers (chrisgriffin.io, weather-star) — their stubs, in their own PRs after this merges; ops's `netlify:sync` sets each `NETLIFY_PREVIEW_HOOK`.
