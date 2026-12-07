# Plan

- The `gate` job reads `LOOP_APP_ID` into job env, since a step's `if:` cannot read a secret.
- A `Mint the loop App's token` step (`id: app`) runs when a PR resolved and the App was passed: `actions/create-github-app-token@f418cff399f7aef4c2f0ad47e25ca7a6abbdd6fc` (v3.4.0), `owner: ${{ github.repository_owner }}`. It revokes the token when the job ends.
- `ops-token` and `target-token` take `steps.app.outputs.token` first, then the old PAT expressions.
- When the App was not passed, one step prints a `::warning::` naming the two secrets.
- `pr-loop-gate`'s input descriptions and its missing-token error name the App.

## Surfaces touched

- migration — expand: this PR; migrate: each caller's stub passes the App's secrets (#137 here, and one PR per fleet repo); contract: #138.
- cost — no new trigger: one installation-token call pair per gate run, on the App's own limit.
