# Testing

<!-- slot:summary -->

TODO(slot): one sentence — what this repo's tests prove.

<!-- /slot:summary -->

<!-- fleet:gate -->

## The gate

- CI runs this repo's gate on every PR; the commands are the `run:` steps of
  its CI workflow in `.github/workflows/`.
- A PR merges only when that gate is green.
- Run the same commands locally before pushing. A failing test is fixed in
  the code, never by weakening the assertion.
- A behavior change starts with a test that fails without it.

<!-- /fleet:gate -->

## Running tests

<!-- slot:commands -->

TODO(slot): each command, what it runs, and anything it needs first (a build, a browser, `xvfb`).

<!-- /slot:commands -->

## What is tested

<!-- slot:layers -->

TODO(slot): each test layer, where its files live, what it covers, and what it cannot reach.

<!-- /slot:layers -->

## Adding a test

<!-- slot:adding -->

TODO(slot): where a new test goes, how it is named, and the fixtures or helpers to reuse.

<!-- /slot:adding -->
