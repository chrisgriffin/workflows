# Spec: the mention placeholder gets plain copy, led by a hidden marker

Issue: https://github.com/chrisgriffin/workflows/issues/144 (pairs with https://github.com/chrisgriffin/ops/pull/3216)

## Done means

- [x] 1. "Post the placeholder" posts `` `<!-- pending-reply -->⏳ Replying to [your comment](${source.html_url}). <!-- reply:placeholder ${context.eventName} ${source.id} -->` ``: one line.
- [x] 2. `test/claude-mention.test.js` pins the `<!-- pending-reply -->⏳` start and the trailing marker, and no longer the old copy.
- [x] 3. **Runnable:** `npm test` exits 0.
