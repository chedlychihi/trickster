<!-- template: spec v4 -->
# The story window explains the story (#1356)

Feature: the story window explains a story in plain words
Targets: docs/specs/pictures/real-descriptions-1.png@9c6cc5b, -2.png@af943f1, -3.png@907d8ce, -4.png@cf9775c (owner confirmed)
Way: short
States: full -1.png, -2.png, -4.png; empty -3.png; narrow none: the story window has one column
Components: new story-rows -1.png@9c6cc5b (nearest Details: one block of text, no labels); variant step-line -2.png@af943f1 (a label and a sentence, to say where the story stands)
Goal: a reader cannot understand a story from its window without opening the spec.
What it is: The story window explains each story in a few plain lines.
Why: Today you have to open a long plan to understand what a story is about.
How it works for you: You open a story and read what it is, why, how it works and what changes. Below, each step says where it stands.
What changes: You can follow every story without reading its plan.
Use case: a reader opens a story to understand it and finds its title twice or words only builders know.
Concepts: problem duplicated information; design progressive disclosure; implementation derived view with fallback; code `describe`
Who: every dashboard reader, the owner first.
Flow:
  1. The reader opens a story → four rows on top say what it is and why; "Where it stands" lists one sentence per step.
  2. The spec changes → the next opening shows the new text.
Who can do what: every reader of the dashboard reads; only a browser that may write ticks a box.
Created / changed: `about` at a spec's yes.
Ends / cleanup: none
Settings: none
Notifications: none
Reuse: `story-data.js:describe` and `linesOf`, `documents.js:specText`, `Checklist.jsx:Line`, `steps.js:askLine`, `steps.js:shownQuestion`, `needs.js:needsList` (waits), `story-view.js:viewsOf` (stage; none for a finished story); new: `repeatsTitle` in `scripts/story/text.js`.
Not included: changes to pictures, documents, last check, Codex or note; the board and "look" cards; rewriting old stories or specs; a check that refuses a text; asking for a description at filing (`## Later`).
Open questions: none

## Use cases
- The owner wants to understand a story without its spec → Spec value 1
- The owner wants to see what is done, runs and waits → Spec value 2
- A story has no spec yet → Spec value 6
- A spec changes → Spec value 9

## User journeys
First and daily:
- 1. Open a story being built. 2. Read the rows and the running part. → test: panel
Failure and recovery:
- 1. Open a story with nothing known. 2. Set a description. 3. It appears. → test: panel
Another person or machine:
- 1. The spec is only on the story's branch; the window reads it there. → test: panel
Leaving and off: none: there is nothing to switch off.

## Parts
| Part | One concern | Build items |
|---|---|---|
| 1 | The window gets the plain words to show, and the title is not shown twice | 4 |
| 2 | The story window shows four plain rows and where the story stands | 4 |

## Spec values
1. Four rows on top, without a group title: "What it is" (in bold), "Why", "How it works for you", "What changes" ("What changed" once finished). "The text comes from the spec once there is one, and is updated when the spec changes." Per row, the first that has text:

| Row | Sources in order |
|---|---|
| What it is | `What it is:`; the spec's `Feature:` (note a); the description of value 11 when it is not split |
| Why | `Why:`; the spec's `Goal:` (note a); sentence 1 of a split `about` |
| How it works for you | `How it works for you:` |
| What changes | `What changes:`; sentence 2 of a split `about` |

- Split: an `about` of exactly two sentences that is not the spec's Feature and Goal. Such a text is never split.
- Note a: only when the story has no `about`, or its `about` is that text.
- "Notes for the builders" stays below.

2. The checklist is titled "Where it stands", with today's count. It stands after the pictures and before "From other stories". One line per step: a label, then one sentence.

| Step | Label | Mark |
|---|---|---|
| done | "Part 1, done", quiet | ticked box, commit at the right |
| an agent works on it | "Part 2, now" | today's working mark; no agent name on the line |
| first open | "Part 3, next" | empty box |
| every later open one | "Part 4, later" | empty box |
| waits for the owner | "Part 3, your call" | "!" in the waiting colour |

- The label takes the part's letter or number. A step that is no part shows its state only: "Done", "Now", "Next", "Later", "Your call". A moved step keeps today's words.
- A part's sentence is its step text without "Part n:", which is its `One concern` cell. Rule `feature-spec` asks there for "a whole sentence that says what the reader gets"; these words replace words of its Parts line, which is at its byte limit.
3. A step waits for the owner when it is an open question step with its `Answer step <id>:` line in `needs` (`steps.js:askLine`).
   - `lines` carries it: no tick box, not counted. One starting "Part n:" takes that part's line: "Part n, your call".
   - The head shows one question (`steps.js:shownQuestion`). That step's sentence is the part's own text, then "Answer at the top." (look only: "Answer in the chat."). With no part, it is the question.
   - Any other shows its whole question, from the step, never the clipped `needs` line, then "Answer in the chat."
   - The head's "Waits for your answer" block stays; it holds the answer field.
4. For a browser that may write, boxes stay tickable as today, with Undo. Commit links, "ticked by you" and the folds ("2 more") stay.
5. Two things leave the section: the "Done when" line above the steps, and a step "from #…" whose story already stands under "From other stories" (it also leaves the count).
6. A story without steps shows "Where it stands" with one computed sentence. When the story is not finished and has no spec, "The parts come with the spec." follows. The first row that fits wins:

| Order | State | Words |
|---|---|---|
| 1 | finished | "Finished." or "Closed, not built." |
| 2 | in the needs list | "It waits for you." |
| 3 | on hold | "On hold." |
| 4 | `inbox`, todo | "Not started." |
| 5 | any other stage | "In progress." |

7. A row without text is left out, with its label. No "No description yet." stands in the window.
8. Plain language: no file names, no story numbers, at most two short sentences per written line.
   - Writers: rule `feature-spec` says it beside the four lines; the critic (`spec-reviewer`) reports a missing, stale or unplain line.
   - Spec lines and `about` show whole.
   - `explain.what` takes a filed text's first two sentences of prose. A text cut there gets `notes` with the whole; until part 2 the old window shows it twice, accepted.
   - One sentence splitter serves this and the split of value 1. No new gate.
9. The window reads the spec at each opening (the story's branch first, `specText`), the one its `critiqued` or `spec-agreed` fact names.
10. The other sections of the window stay as they are.
11. A story's description is its `about` when that does not repeat the title, else the agreed spec's Feature and Goal, else the filed text that does not repeat it, else nothing. "Repeats the title" means the title, the whole title or its first sentence, ignoring end punctuation and spaces, or a text ending "…" that the title starts with. Notes that only repeat the title are left out.
12. Agreeing a spec writes `about` when it has none or one that repeats the title or an earlier agreed version (`keepAbout`): from `Why:` and `What changes:` when the spec has them, else Feature and Goal as today.
13. Old stories lack rows. With a two-sentence `about` and no spec: Why and What changes only. The four lines are written for accepted stories that have a spec, #1314 first, as a small text task after part 2. It also rewords the open part cells of open stories with a spec, #1314 first; done cells stay, so no done step opens again (`spec-parts.js:reconciled`).
14. Whoever changes the Spec values of an open spec adds or updates the four lines in the same commit. The "Spec values changed" message (`spec-ready.js`) adds "check the four head lines too".

## Compare list
All lines: owner 26-12.
- top heading: today "Details", target none
- description: today one paragraph, target four labelled rows → four rows
- What it is text: today body weight, target larger and bold → larger and bold
- notes opener: today under the text, target under the rows → under the rows
- section title: today "Checklist", target "Where it stands" → "Where it stands"
- section place: today after "From other stories", target before it, after pictures → the target
- done-when line: today shown, target none → none
- step text: today the step's full text, target label column and sentence → label and sentence
- "from #…" step: today listed, target none → under "From other stories" only
- working line: today filled row with agent and time, target mark and "now" → the target; the agent stays in the head
- waiting step: today an empty box, target orange "!" and label → the target
- no steps: today "Comes with the spec.", target "Not started. The parts come with the spec." → the target
- "Waits for your answer" block: today in the head, target not drawn → stays, it holds the answer field (spec read 26-12)
- What it is in -3.png: built without it until the story has a spec; the owner was told so when asked for A or B
- commit on a done step: as in -4.png, also in -2.png
- step sentences and the count in -4.png are samples (the real #1194 has six steps)
- stage bar, tabs, pictures, footer: no difference

## Components
| Row | story-rows | step-line |
|---|---|---|
| Question | what is this story | where does it stand |
| Pieces | 4 labelled texts, notes opener | mark, label, sentence, commit, Undo |
| Given up | group title | done-when line, agent name, "from #…" row |
| Size and place | top of Story tab | after pictures |
| Behaviour | notes open in place | tick, Undo, commit link, folds |
| Any data | missing row left out; long text wraps | none; many fold; long text wraps |


## Touches
**Files and callers**:

| Part | Code files | Text files |
|---|---|---|
| 1 | `scripts/story/text.js`, `scripts/dashboard/story-data.js`, `scripts/story/spec-agree.js`, `scripts/story/spec-ready.js` | `rules/feature-spec.md`, `agents/spec-reviewer.md` |
| 2 | `dashboard-src/story/Sections.jsx`, `dashboard-src/story/Story.jsx`, `dashboard-src/story/Checklist.jsx`, `dashboard-src/story/story.css` | the built assets |

Callers: `storyData` by `dashboard/server.js`; `Details`, `Checklist` by `Story.jsx`; `keepAbout` by `spec-agree.js`; `assess` by `cards.js`, `spec-agree.js`.
**Gone or changed**: changed `spec head template` (1); changed `Spec values changed message` (1); changed `Details` (2); gone `Comes with the spec.` (2).
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/spec-ready-facts.test.js` | keep | the message gains words after the matched ones | 1 |
| `test/story/real-description.test.js` | update | the three expects of "No description yet." become an empty text | 1 |
| `test/dashboard/window-read.test.js` | update | `Details`: tables and lists stand under "Notes for the builders" | 2 |
| `test/dashboard/window-words.test.js` | keep | an agreed spec with no `about` still shows its Feature | 2 |
| `test/dashboard/window-lists.test.js` | update | the line of a part in work says "now", not the agent | 2 |
| `test/dashboard/new-story-window.test.js` | keep | the step's text stays in its line | 2 |
| `test/dashboard/new-story-window-review.test.js` | keep | `Details` there is the edit form's field | 2 |

**Lanes**: `story`, `dashboard`.
**Build items**: 8.
**In flight**: PR #685 (`rules/feature-spec.md`) lands before part 1.

## Later
For a later spec: `story idea --about`, the hint at filing, `story accept` asking for a description, the status line (`no-description`).

## Alternatives and non-goals
- Drawing A, five rows: the owner picked B.
- A copy of the lines in the story: goes stale.

## Design probe
Uncovered: a "look" card reads `row.about` itself: Not included.
General form: one function from story and spec to the rows.
Wins: stories with a two-sentence `about` get two rows at once.
Cost: four sentences and plain part cells per new spec.
Changeability: sources and computed words stand in `story-data.js`.
Loop: a new or changed spec opens it; the critic and the changed-values message notice a missing line; that commit closes it.

## Rollout
No new state field, no migration; reverting a part's commit undoes it.

## Contract
| What | Change |
|---|---|
| "Spec values changed" message | gains "check the four head lines too" |
| Spec head | new, optional: `What it is:`, `Why:`, `How it works for you:`, `What changes:` |
| `GET /api/state/story/<id>` | gains `explain: { what, why, how, changes, stands }`, empty ones left out; `lines[]` gains `part` (letter or number as text, left out for no part) and `asks` (the question step's whole text without "Part n:") and `top` (true when the head shows it); `text` is unchanged, "Part n:" included; `own` stays the whole text, never cut, empty when nothing is known; only `explain.what` is cut |
| Window | `[data-win-details]`, `[data-checklist]` and `[data-step]` stay; each row is `[data-explain="<field>"]` |

## Test plan
Journey panel (`test/story/story-panel.test.js`, data):
  1. Spec with the four lines on the story's branch → `explain` has those texts, whole; a changed line shows on the next read.
  2. No spec, two-sentence `about` → why and changes. One sentence → what. Nothing known → stands only.
  3. Spec without the four lines, `about` none or its Feature and Goal → Feature is what, Goal is why, nothing split.
  4. Filed text with three sentences and a table → two sentences in what, the whole in `notes`.
  5. `stands`: each row of value 6; two that fit take the lower order.
  6. `trickster story step add <id> question "…"` → `lines` has it with the whole `asks`, not counted; the head's one has `top`; with "Part 2:" it replaces part 2's line.
Journey panel window (`test/dashboard/story-panel-window.test.js`):
  1. Rows on top with their labels; a missing one has no label; finished says "What changed".
  2. "Where it stands" after the pictures and before "From other stories"; done, now, next, later (only the first open says "next") and your call read as values 2 and 3.
  3. A browser that may write ticks a box and undoes it; a "from" step under other stories is not listed or counted.
  4. No steps → the sentence; no "Done when" line.
Journey real description (`test/story/real-description.test.js`):
  1. Agreed spec: an `about` equal to the title is written over, from Why and What changes when there; one set by hand stays.
  2. Changed Spec values → the message ends with the head-line words.
Rules (unit tests): `repeatsTitle` with punctuation, first sentence, "…", empty text; the sentence splitter.
Test files: `test/story/story-panel.test.js`, `test/dashboard/story-panel-window.test.js`, `test/story/real-description.test.js`

## Critique
Critic: spec-reviewer 26-12 at 6e6a80c1, 8 findings
- 1: declined: no spec change; the story is set to kind fix.
- 2: → Spec value 12: `keepAbout` reads the new lines; value 1: Feature and Goal are never split.
- 3: → Spec value 14: the changed-values message asks for the four lines.
- 4: → Spec value 6: the state table and its order.
- 5: owner: drawing B; filing moved to ## Later.
- 6: → Spec value 13: which rows an old story lacks.
- 7: → ## Contract: field names, computed on the server, the window's hooks stay.
- 8: → Spec value 8: one splitter; tables and lists to the notes.

First read, at fc832085, 5 findings, all kept.

Last read: spec-reviewer 26-12 at 13447fc6, 4 findings, all taken
- 1: → Spec value 8 and ## Contract: `own` whole, only `explain.what` cut; the old expects change in part 1.
- 2: → Spec value 6 and ## Contract: server sources, row 4, `inbox`, the field types.
- 3: → Spec value 3: question steps in `lines`; one ## Compare list line.
- 4: → ## Compare list: "What it is" in the no-spec drawing.

Draft read: ux-reviewer 26-12 on the drawings, 5 findings
- 1: → Spec value 2 and 13: whole sentences in new cells; open old cells reworded after part 2.
- 2: → Spec value 2: only the first open step says "next".
- 3: → Spec value 2: no "Step" word; the count in -4.png is a sample.
- 4: → Spec value 3: "Answer at the top."; whole questions from the step.
- 5: declined: "Where it stands" without steps stays, the owner picked that picture; the `stands` table is cut.
Owner: recommended answers, unattended 26-12, values cc9a75e7, main 9fc70490c

## Status
Done: spec with the owner's drawing B (26-12). Tests first 448f68a6 for the title rules; tests first: d7c461a4 for part 1, ac901e62 for part 2.
Built: part 1 (Codex, then a builder), part 2 (ed7c03b0), the four lines in rule `feature-spec`. Next: ship, reviews, then the text task of Spec value 13.
