# Plan

One step, `Check the issue still waits for a groom`, before `Dispatch the groom` in `_reusable-claude-mention.yml`; the dispatch's `if:` reads its output.

## Surfaces touched

- `_reusable-claude-mention.yml`: every calling stub. No input, permission or secret changes, so no stub changes.
- README § the responder.

## Design

- The body and its two test files, which exist. Reuses the `actions/github-script` pin and the test harness that runs a step's script.

## Edge cases

- The issue cannot be read: the groom is sent. Test: "an issue that cannot be read is sent".
- A claim after the read: the groom run's own check, unchanged.
- An assignee the loop does not know: the groom is sent. Test: "claimed by someone the loop does not know".
