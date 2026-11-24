---
name: reuse-first
description: Use at the start of a spec's Reuse line, a trickster:test-writer job and a trickster:builder job, before the first test or line of a new kind, variant or mode.
---

# Reuse first

A variant (a kind, a mode, a second provider) goes through the existing function or service as data, never a parallel
`<variant>-<thing>` file.

Find the twin (a few minutes, before any test or code):
1. Name the concept (a confirm step, a settings tab, an import) and search it: its words, its ids, its keys. With
   graphify installed, `graphify affected "<name>"` shows who uses a function you'd extend.
2. Look in the closest existing variant, then the project's shared code (`runtime.paths` of the config).
3. Found: the new case is data (an argument, a table row) of that function; refactor the function first if it
   hard-codes the old case, with its own tests. Not found: say "new: none exists" and what you searched.
4. After building, `trickster doctor --audit` flags a near copy (a 15+ line function matching another at 85%):
   extend instead.

Write it in the hand-off: "extends <file>:<function>", or "new: none exists (searched …)".
