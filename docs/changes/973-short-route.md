### The short route for small text changes (#973)

- A text change of at most `shortLines` lines (150; 0 in night) takes the short path: one reader, no job card, no wait on a file another story declares when git merges both cleanly. `trickster next` on a `docs` or `chore` story names it.
- Merge asks one reader: the security-reviewer for a steering text, else the card-reviewer. A steering text that is not short asks both. Such a PR needs a linked story.
- A `docs` or `chore` story that holds code is tested first, like a fix.
- A spec may carry `Words: "<old>" → "<new>" (owner confirmed)` in place of `Targets:`.
