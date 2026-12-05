# Spec: The inline RULES copy matches ops's single-source rules

## Overview

`_reusable-node-ci.yml` carries an inline copy of ops's `repo/single-source.json`. A recent change added two rules there (Chris's voice is written once; a rejected phrase never comes back reworded), so the copy is stale and ops's daily audit reports it broken. Issue: #105.

## Success criteria

- [x] The inline `RULES` in `_reusable-node-ci.yml` equals the operator's `repo/single-source.json`. **Runnable:** in an operator checkout, `compareInline` in `repo/check-public-workflows.mjs` returns `[]` for this branch's `_reusable-node-ci.yml` (it returns the RULES finding for `v1` today).
- [x] `npm run verify` passes.
