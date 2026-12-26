# Plan

One row in `rules.json`, and a test of its pattern.

## Surfaces touched

- `.github/actions/repo-standard/rules.json`: every caller's `build / ci` reads it from `develop`, so the one remaining copy goes first.

## Design

- The row goes in `rules.json`, the one list both checks read. No script changes.

## Edge cases

- A bold or wrapped copy: matched, since both checks fold whitespace. Test: the pattern on the copy's wording.
- A link to the home, or a line that only says a vault exists: not matched. Test: the same pattern on both.
