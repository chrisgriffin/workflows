# Plan

- Surfaces: the four bodies' `runs-on`, `test/workflows.test.js`, `README.md`.
- Design: a literal `ubuntu-slim` where the job never varies; an expression on `inputs.extra_build_command` in `release-pr`, since the caller's command decides what the job needs.
- Edge cases: the runner ends a job at 15 minutes, so a slim job's own timeout stays under it.
