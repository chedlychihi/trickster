<!-- template: spec -->
# Story window: plain words (#1186, part G)

Value 17 of `story-window-checks.md`. Asked for by the user on 24-12 ("the data and what gets written matters") and agreed the same night ("Yes, plain lines").

**Root cause**: History and the description show texts that agents wrote for each other. Nobody writes a sentence for the user, so no layout can make them readable.

| Today | New |
|---|---|
| "test-writer: DONE_WITH_CONCERNS: 45 failing tests, parts A-F, commit 7c3ea9b8, not pushed" | "Tests written for all six parts of the story window" |
| "Put on hold", "claude" | "Waits for the Done section" |
| "Why: Group 2 of the dashboard leftovers, takes in the Checks page look" | "The story window says at once what a story is, where it stands and what it needs from you." |

## Rules

1. **An agent's line for the user**: `for-you: <one sentence>` in the closing block of its report, beside the `fact:` lines, in any order.
   - What the user has now or what is wrong, in their words, at most 140 characters. No commit, file, command, story number or status word.
   - The stop hook keeps it as `plain` on the agent's run and on the log entry of its report.
   - Missing, too long or with one of those in it: it is not kept, nothing is refused, no agent is sent back. History then says a fixed sentence.
2. **Fixed sentences**, by role and result, for old entries too:

   | Entry | Sentence |
   |---|---|
   | tests written, built, pull request opened, merged | "Tests written", "Built", "Pull request 644 opened", "Merged" |
   | a review | "Card review: approved", "Card review: 3 points to fix"; without a count "points to fix" |
   | an agent that stopped or needs something | "Builder stopped", "Builder needs an answer" |
   | hold, resume | what it waits for, "Goes on" |
   | the plan | "Moved into the plan", "Moved out of the plan", with the reason |
   | anything else | its first sentence, under Everything only |
3. **Who** stands beside a line only when it says something: "You decided", else the role's name. "hook", "claude" and a session's name are never shown.
4. **The technical text stays**: a click on a line opens it in place, as formatted text (value 4). A line without more text is no button.
5. **The description** (Details): what you get and why, two or three sentences.
   - A story with an agreed spec: the spec's `Feature:` and `Goal:` lines, kept as `about` by `trickster story spec-ready`.
   - Before: the text the story was filed with, without `Why:` in front and without "Merged from" blocks (those stand under "From other stories").
   - Below it one closed line, "Notes for the builders", opens today's whole text. Nothing to add: no line.
   - The board's quick look reads the same `about`.
6. **The writing rule** says both things once: `Feature:` and `Goal:` are read by the user; `for-you:` stands in the report order.

## Build items

| Item | Files |
|---|---|
| The line is read, checked and kept | `scripts/story/fact-lines.js`, `scripts/hooks/agents-status.js`, `scripts/lib/agent-runs.js` |
| The sentences and the description on the server | new `scripts/dashboard/plain-words.js`; `scripts/dashboard/story-data.js`; `scripts/story/spec-ready.js` |
| The window shows them; the rules name them | `dashboard-src/story/Contents.jsx`; `rules/agent-reports.md`, `rules/feature-spec.md`, the agent files that list the report's order |

After part C: it changes what C's list shows, not how it is grouped.

## Rejected

| Way | Why not |
|---|---|
| A model rewrites old entries | costs tokens for finished stories; the fixed sentences do it for nothing |
| Refuse a report without the line | an agent sent back for one sentence costs more than the sentence gives |
| Only a better layout | the text stays unreadable |

## What opens and what closes

An agent's stop writes the line and closes it. When lines stay away, the fixed sentences show it; `trickster story learn` counts reports without a line, so the retro names the role that forgets it.

## Tests (journey window-words, `test/dashboard/window-words.test.js`, and `test/story/story-fact-lines.test.js`)

1. A report with `for-you:` between its `fact:` lines → the facts count as before, the line is kept
2. 141 characters, a commit, a path, `#12`, `DONE` in it → not kept, the facts still count, no finding
3. A story with old entries only → the fixed sentences; no "hook", no "claude"; the whole text after a click
4. A story with an agreed spec → its Feature and Goal; a filed one → its text without "Why:" and merged blocks; the notes stay behind one line
