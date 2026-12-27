<!-- template: spec -->
# Story window: plain words, part G

Value 17 of `story-window-checks.md`. Asked for by the user on 24-12 ("the data and what gets written matters") and agreed the same night ("Yes, plain lines").

**Root cause**: History and the description show texts that agents wrote for each other. Nobody writes a sentence for the user, so no layout can make them readable.

| Today | New |
|---|---|
| "test-writer: DONE_WITH_CONCERNS: 45 failing tests, parts A-F, commit 7c3ea9b8, not pushed" | "Tests written for all six parts of the story window" |
| "Put on hold", "claude" | "Waits for the Done section" |
| "Why: Group 2 of the dashboard leftovers, takes in the Checks page look" | "The story window says at once what a story is, where it stands and what it needs from you." |

## Spec values

Value 17: every section below.

## Rules

1. **An agent's line for the user**: `for-you: <one sentence>` in the closing block of its report, beside the `fact:` lines, in any order.
   - What the user has now or what is wrong, in their words, at most 140 characters.
   - Not kept when it is longer or holds a commit (7 or more hex signs with a digit), a path or file name, `#n`, text in backticks, or a word of capitals with an underscore or one of the report's status words. Nothing is refused, no finding, no agent is sent back.
   - It is kept as `plain` on the agent's run and on the log entry of its report. The hand-back carries it to the stop. A last message with only `for-you:` never replaces a hand-back: only `fact:` and `verdict:` lines do.
2. **Fixed sentences** when there is no such line, for old entries too, read from the entry's own text:

   | Entry | Sentence |
   |---|---|
   | tests written, built; with DONE_WITH_CONCERNS | "Tests written", "Built"; "…, with a remark" |
   | pull request, merge | "Pull request 644 opened", "Merged" |
   | a review | "Code review: approved", "Code review: 3 points to fix"; without a count "points to fix" |
   | BLOCKED, NEEDS_CONTEXT | "Builder stopped", "Builder needs an answer" |
   | an agent's message without a status word | under Everything only, its first sentence; never "stopped" |
   | a decision of yours | its first sentence, without "Owner <date>:", "round n" in front |
   | an answer to a question | "You answered: <answer>" |
   | the round limit | "Two rounds of fixes were not enough", with what was chosen |
   | hold, resume | "On hold until <story's name> is merged", else until its day, else "On hold"; "Goes on" |
   | the plan | "Moved into the plan", "Moved out of the plan" |
   | anything else | its first sentence, under Everything only |
3. **One event, one line**: a review with the same role, verdict and commit; a merge; a hand-back and its stop. The line and the count come from the later entry. "n times" counts only what really happened again.
4. **Who** stands beside a line only when it says something: "You decided", else the role's name. "hook", "claude" and a session's name are never shown.
5. **The technical text stays**: a click on a line opens it in place, as formatted text (value 4), with a hold's reason and a move's reason. A line without more text is no button.
6. **The description** (Details): what you get and why, two or three sentences.
   - A story with an agreed spec: its `Feature:` and `Goal:`, each read to the next label or blank line; of several agreed specs the newest. A line that starts with "the user" or "owner", is only a quote or holds `#n` is left out; one good line is enough.
   - `scripts/story/spec-agree.js` keeps it in the story's field `about`, which grows from 140 to 400 characters; a text somebody set by hand stays. A story agreed before: the window takes it from the spec it reads for value 9.
   - No spec or no good line: the filed text without its title in front (also a cut one), without the word "Why:" at a paragraph's start and without "Merged from" blocks.
   - Below it one closed line, "Notes for the builders", opens the whole text. Nothing to add: no line.
   - The board and its quick look read `about` first, then the details.
7. **The writing rule**: `Feature:` and `Goal:` are read by the user: no quote, date or story number in them. `for-you:` stands in the report order.

## Build items

| Item | Files |
|---|---|
| The line is read, checked and kept | `scripts/story/fact-lines.js`, `scripts/hooks/agents-entry.js`, `scripts/hooks/agent-gates.js`, `scripts/story/log-types.js`, `scripts/lib/agent-runs.js`; `scripts/hooks/agents-status.js` only passes it on (259 lines) |
| The sentences and the description on the server | new `scripts/dashboard/plain-words.js`; `scripts/dashboard/story-data.js`, `scripts/dashboard/rows.js`; `scripts/story/spec-agree.js`, `scripts/story/extras.js` |
| The window shows them; the rules name them; lines that stay away are counted | `dashboard-src/story/Contents.jsx`; `rules/agent-reports.md`, `rules/feature-spec.md`, the agent files that list the report's order; the pack of `trickster story learn` |

After part C: it changes what C's list shows, not how it is grouped. Old tests: `test/dashboard/window-lists.test.js` update (the sentences under Everything), `test/story/story-fact-lines.test.js` update.

Part A takes the boxes: `dashboard-src/shared/Head.jsx`, `dashboard-src/shared/Label.jsx`, `dashboard-src/shared/parts.css` and the two rows of `docs/rules/dashboard-look.md` that ask for them.

## Rejected

| Way | Why not |
|---|---|
| A model rewrites old entries | costs tokens for finished stories; the fixed sentences do it for nothing |
| Refuse a report without the line | an agent sent back for one sentence costs more than the sentence gives |
| Only a better layout | the text stays unreadable |

## What opens and what closes

An agent's stop writes the line and closes it. When lines stay away, the fixed sentences show it; `trickster story learn` counts reports without a line, so the retro names the role that forgets it.

## Test plan

Journey window-words, `test/dashboard/window-words.test.js`, and `test/story/story-fact-lines.test.js`.

1. A report with `for-you:` between its `fact:` lines → the facts count as before, the line is kept; a hand-back with a fact, then a last message with only `for-you:` → the fact counts
2. 141 characters, a commit, a path, `#12`, `DONE` in it → not kept, the facts still count, no finding
3. Old entries only: a build with a remark, a paused agent, a review logged twice, a merge logged three times, a decision with "Owner 23-12, round 1:" → one plain line each; no "hook", no "claude"; the whole text after a click
4. An agreed spec whose Feature wraps and whose Goal is a quote → the Feature alone, whole; a filed story → its text without title, "Why:" and merged blocks; the notes behind one line
5. Three pictures in the window: swipe, arrow keys and a click → the picture window; Esc closes it and the story stays (journey window-read)

## Status

Not built: part G of `story-window-checks.md`.
