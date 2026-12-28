---
name: reuse-first
description: Use at the start of a spec's Reuse line, a trickster:test-writer job and a trickster:builder job, before the first test or line of a new kind, variant or mode.
user-invocable: false
---

# Reuse first

A variant (a kind, a mode, a second provider) goes through the existing function or service as data, never a parallel
`<variant>-<thing>` file.

Find the twin (a few minutes, before any test or code):
0. Run `trickster references list --story <id>` and read those picks in `docs/references/<name>.md`, Worth taking
   first, the rest on demand. Only the parent's area and `*` apply; without an area only `*` applies. At spec start,
   no pick or only stale dates (older than `referenceMaxAgeDays`, default 180 days) means offer suggestions via
   skill `references` before the Q&A; offer research again, never refresh automatically. Patterns only: put
   `from <name>: <pattern>` in the spec's Reuse line for each pattern taken; explain any departure there.
1. Read what exists: `trickster map parts <folder>` lists the folder's parts, most used first. Judge the list yourself, then
   search the concept's words, ids and keys. `trickster map uses <file or name>` shows who uses a part you'd extend.
2. Look in the closest existing variant, then the project's shared code (`runtime.paths` of the config).
3. Found: the new case is data (an argument, a table row) of that function; refactor the function first if it
   hard-codes the old case, with its own tests. Not found: say "new: none exists" and the `map parts` folder you read.
3b. Probe answers: rule design-probe.
4. After building, `trickster doctor --audit` flags a near copy (a 15+ line function matching another at 85%):
   extend instead.

Tests (extend before you add, update shared tests):
1. A new test goes in the existing test file of the module it tests; a new file only when none covers it, and the
   report says so.
2. A new step of a flow extends that flow's journey, never a parallel journey.
3. A spec change to a value shared tests, fixtures or helpers assert rewrites them in the tests-first commit, never a
   second test beside the old one.
4. Reuse `test/helpers`; a new helper only when none fits, never a near copy.

Write it in the hand-off: "extends <file>:<function>", or "new: none exists (searched …)".
