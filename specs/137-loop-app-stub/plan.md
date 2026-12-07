# Plan

- The stub's `OPS_GH_TOKEN` line becomes the App's two secret lines, with a comment; the header still names the CI names and the optional TARGET_TOKEN line as a repo's own, because ops's `fleet/registry.mjs` still appends that line.
- The stub tests pin the four secrets and keep the `TARGET_TOKEN` render, now after `LOOP_APP_PRIVATE_KEY`.
- README § The stubs every caller carries says the same.

## Surfaces touched

- migration — merges after #136, which declares the App's secrets; a stub that passes an undeclared secret fails at startup.
