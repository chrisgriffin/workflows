# Spec: Drop the copied-code check from the Node CI body

**Issue**: [#173](https://github.com/chrisgriffin/workflows/issues/173)

## Overview

The check for copied code (#169) ran as a step of `_reusable-node-ci.yml`, once per calling job, so a repo calling the body from a second job reported each copy twice and needed a stub change per repo to turn it off there. The fleet's operator now runs the same check once per pull request when it grades it, so this body drops the input, the step and the composite action.

## Success criteria

- [x] `_reusable-node-ci.yml` has no `jscpd` input and no Copied code step, and `.github/actions/copied-code` is gone.
- [x] README and the tests name no copied-code check here.
- [x] **Runnable:** `grep -rlE 'jscpd|copied-code' .github README.md test package.json` prints nothing and exits 1 (it lists five files today).

## Out of scope

- The check itself, which runs where the fleet's operator grades a pull request.
