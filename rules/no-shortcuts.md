# No shortcuts: excuses and proof

Read by `trickster:builder`, `trickster:test-writer`, Codex and skill `feature-build`; the main conversation follows it too. Each row is a
step agents skip and why the skip is wrong. A new excuse seen twice gets a row (an override of this rule, `trickster
doctor`, keeps the project's own rows).

## Excuses

| The excuse | Why it's wrong |
|---|---|
| "Small change, no spec needed" | A change users notice needs an agreed spec; which fix needs one: skill `orchestrate`, `notice.md`, "Small fix". |
| "I'll write the test after the code" | The failing test is the branch's first commit; a test written after pins the code, not the behaviour. |
| "The test fails, good enough" | It must fail because the feature is missing, never a typo, a missing import or a broken fixture. |
| "My one test passes, so it's done" | The tests the change affects pass too, not only the new one. |
| "The screen is fine, I read the code" | Every screen created or changed is looked at as a picture. |
| "Docs can follow in another PR" | Lines your change makes wrong change in the same PR, then `trickster doctor --audit`. |
| "It's only a refactor, nothing to test" | Old tests stay green unchanged; a test you had to change is named in the hand-off with its reason. |
| "The reviewer found it, so I change it" | Check each finding against the code first; a wrong one is pushed back with evidence (file:line). |
| "The agent said done" | The diff, the commit order and one test run say it, never the report (yours included). |
| "That process will end on its own" | Every process you started is stopped before the report ("Processes left: none"). |
| "I'll re-run it to see why it failed", "a quick patch for now" | Read the saved cause; re-run only after a change. A cause not saved, or a patch around a root, is a product bug: fix the root on the owning story. |

## Comments

For writers:

- A comment says only what the code cannot show (why it is this way, a limit, a trap), one or two short lines, no history, no retelling of the code.
- Whoever changes code corrects its comments in the same commit; the reviewer checks exactly that; a wrong comment counts as a fault.
- Bad: `// loops over all orders`. Good: `// Oldest first: the bank refuses a newer refund before an older one.`
- A story number stands only beside the reason, never in its place.
- "Only what the code cannot show" does not judge the project's own comment style, a file's opening line that says what it is for, doc comments, licence heads, lint and type directives, `early:`, `trickster:` and `shortcut:` notes.
- Correcting comments holds for all of them: one your change makes wrong is corrected.
- Never rewrite comments of code you do not change.

For the reviewer:

| Case | Result |
|---|---|
| Scope | only comments beside changed lines; no extra search or run |
| Wrong against the new code | a fault met in natural use, in a file the story changes: finding in the one batch, `file:line` and the true text |
| Found after that batch | a low, unless the fix made it wrong |
| Unneeded, wording, length, style | not reported |

## Proof before "done"

The report ends with this list, each line ticked with its result (`[x] affected tests: 14/14 pass`), or unticked
with why:

- [ ] Tests first: the failing commit and the reason each test failed
- [ ] Your tests now pass (command and count)
- [ ] The tests the change affects pass (count)
- [ ] Touched lanes: `[x] touched lanes: unit 212/212, journeys 40/40`, or `not required by builderCheck related`; name `OS: <os>; lanes not run on linux` (#863)
- [ ] Screens looked at (files), or "no screen changed"
- [ ] Docs your change made wrong updated, `trickster doctor --audit` clean
- [ ] Processes left: none
