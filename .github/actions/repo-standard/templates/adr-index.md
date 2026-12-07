# Decision records

<!-- fleet:intro -->

This folder records the decisions this repo's own PRs implement, so each one
travels with the code it shaped. A decision that spans repos, or decides
across them, is recorded outside this repo with the other fleet-wide
decisions, and is summarized below in one line, never copied.

Each record is `ADR-NNN-<slug>.md`, numbered in order within this repo. It
opens with YAML frontmatter carrying `status` (`proposed`, `accepted`,
`superseded` or `deprecated`), `date`, and `superseded-by: ADR-NNN` when it
has a successor; then `# ADR-NNN: <title>`; then `## Context`,
`## Decision` and `## Consequences`, in that order.

<!-- /fleet:intro -->

## Records

<!-- slot:records -->

TODO(slot): a table with one row per record, newest last: `| [ADR-NNN](./ADR-NNN-<slug>.md) | <date> | <status> | <the decision in one line> |` under the header `| ADR | Date | Status | Decision |`. A repo with none yet writes "None yet."

<!-- /slot:records -->

<!-- fleet:fleet-decisions -->

## Fleet decisions (recorded outside this repo, summarized here)

- 2026-09-17, Adopt GitHub Spec Kit fleet-wide as the spec layer, without rewiring the loop: every change starts as a Spec Kit spec, and the loop, the board and every gate stay as they are.

<!-- /fleet:fleet-decisions -->
