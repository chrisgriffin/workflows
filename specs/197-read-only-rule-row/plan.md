# Plan

One row in `rules.json`, and a test of its pattern.

## Surfaces touched

- `.github/actions/repo-standard/rules.json`: every caller's `build / ci` reads it from `develop`, so the one remaining copy goes first.

## Design

- The row goes in `rules.json`, the one list both checks read. No script changes.

## Edge cases

- A bold, reordered or wrapped copy: matched. Test: the pattern on each wording, and a wrapped copy run through the check.
- A link to the home, or a rule about another branch: not matched. Test: the same pattern on both.
