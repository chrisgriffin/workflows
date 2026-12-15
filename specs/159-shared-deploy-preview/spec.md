# Spec: Shared deploy-preview body for every Netlify site

## Overview

Each repo's Netlify deploy preview is its own workflow: chrisgriffin.io's `deploy-preview.yml` holds the whole body, and weather-star used Netlify's built-in previews instead. Move chrisgriffin.io's body here as `_reusable-deploy-preview.yml`, with the Netlify site as an input, so every site's previews run the same body from a thin stub.

## Success criteria

- [ ] `_reusable-deploy-preview.yml` takes a `site` input and the `NETLIFY_PREVIEW_HOOK` and optional `RELEASE_PR_TOKEN` secrets, and builds, links and writes the preview as chrisgriffin.io's workflow did, at `<branch>--<site>.netlify.app`.
- [ ] **Runnable:** `npx jest test/deploy-preview.test.js test/workflows.test.js` passes.
- [ ] `npm run verify` exits 0.
