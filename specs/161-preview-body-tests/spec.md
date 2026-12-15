# Spec: The deploy-preview body's full test suite, beside the body

## Overview

#160 moved chrisgriffin.io's deploy-preview body here with a thin test. Its full suite moves here too, with the link run for two sites so the `site` input is exercised.

## Success criteria

- [ ] `test/deploy-preview.test.js` holds every assertion chrisgriffin.io's test made about the body, the link checked on two sites at each one's longest branch.
- [ ] **Runnable:** `npx jest test/deploy-preview.test.js` passes.
- [ ] `npm run verify` exits 0.
