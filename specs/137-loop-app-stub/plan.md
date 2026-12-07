# Plan

- The stub's `OPS_GH_TOKEN` line becomes the App's two secret lines, with a comment; its header says only the CI names are a repo's own.
- The stub tests drop the `TARGET_TOKEN` render and pin the four secrets.
- README § The stubs every caller carries says the same.

## Surfaces touched

- migration — merges after #136, which declares the App's secrets; a stub that passes an undeclared secret fails at startup.
