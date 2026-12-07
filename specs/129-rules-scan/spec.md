# Spec: repo-standard scans the paths a caller names for a restated rule

Issue: [#129](https://github.com/chrisgriffin/workflows/issues/129). The operator's test of its own docs against the rules moves here, so the rules list has one home.

## Success criteria

- [x] `repo-standard` takes a `rules-scan` input of space-separated paths (files, or directories scanned for `*.md`). Empty, the default, adds nothing: `CLAUDE.md` is checked as today. Set, it fails on any scanned doc that restates a rule outside its home. It also fails when a rule's home is in the checkout but lacks its `## <section>` heading or the rule's wording, and when a named path does not exist.
- [x] `_reusable-node-ci.yml` passes a `rules_scan` input through to it.
- [x] Every row in `rules.json` names its home doc's current section.
- [x] Tests cover each pass and each failure above.
- [x] **Runnable:** `grep -q "rules-scan:" .github/actions/repo-standard/action.yml && ! grep -q "Channels (Slack" .github/actions/repo-standard/rules.json` exits 0 (exits 1 on `develop` today).
