<!-- template: spec v4 -->
# The story window explains the story (#1356)

Feature: the story window explains a story in five plain parts
Targets: pending, the drawing from the ux-reviewer
States: no spec; spec with the four lines; spec without them; no description at all; finished story
Goal: a reader cannot understand a story from its window without opening the spec.
What it is: The story window explains each story in a few plain lines.
Why: Today you have to open a long plan to understand what a story is about.
How it works for you: You open a story and read what it is, why, how you use it, what changes and where it stands.
What changes: You can follow every story without reading its plan.
Use case: a reader opens a story to understand it and finds its title twice or words only builders know.
Concepts: problem duplicated information; design progressive disclosure, empty state; implementation derived view with fallback; code `describe` (`scripts/dashboard/story-data.js`), `aboutSpec`, `filed` (`scripts/dashboard/plain-words.js`), `about` (`scripts/story/extras.js`), `Details` (`dashboard-src/story/Sections.jsx`)
Who: everyone reading the dashboard, the owner first; writers are whoever files a story or writes its spec.
Flow:
  1. The reader opens a story → the top of the Story tab shows What it is, Why, How it works for you, What changes, Where it stands.
  2. A row has no text → its row is not there, no heading and no placeholder.
  3. The spec changes → the next opening of the window shows the new text.
  4. Someone files a story without a description → saved, and the output says `Next: trickster story set <id> --about "<what is wrong today>. <what you get>."`
  5. Someone accepts such an idea → exit 1, nothing changes: `#<id> has no description: trickster story accept <id> --about "<what is wrong today>. <what you get>."`
Who can do what: reading is open to every reader of the dashboard; filing is never refused; `accept` stays the main conversation's and asks for a description.
Created / changed: `about` on the story (`idea --about`, `add --about`, `accept --about`, `set --about`, the agreed spec); four head lines in a new spec. The window stores nothing.
Ends / cleanup: none
Settings: none
Notifications: none
Reuse: `story-data.js:describe` (extended to the rows), `documents.js:specText`, `plain-words.js:filed` and `aboutSpec`, `spec-parts.js:partSteps`, `Story.jsx` `stage` and `wait`, `Now.jsx:endedWords`, `extras.js:applyBrief` (400 characters); new: `repeatsTitle` in `scripts/story/text.js`.
Not included: any change to the pictures or the documents in the window; the board card and the "look" card; bulk rewriting of old stories or specs; a sentence or word check that refuses; a new dashboard form field.
Open questions: see `## Status`.

## Use cases
- The owner wants to understand a story without opening its spec → Spec value 1
- A reader opens a story that has no spec yet → Spec value 12
- A spec changes and the reader needs the new text → Spec value 5
- A person or agent files or accepts a story → Spec value 8

## User journeys
First and daily:
- 1. Open a story with an agreed spec. 2. Read the five rows. → test: panel
Failure and recovery:
- 1. Open a story without spec or description. 2. Set a description. 3. It appears. → test: panel
Another person or machine:
- 1. The spec stands only on the story's branch. 2. The window reads it there. → test: panel
Leaving and off: none: there is nothing to switch off.

## Parts
| Part | One concern | Build items |
|---|---|---|
| 1 | The title is not shown twice, and specs carry four plain lines | 4 |
| 2 | The story window explains the story | 4 |
| 3 | Filing a story asks for a description | 6 |

One pull request for 1 and 2 together needs 7 code files, over 4. So it is cut between them; part 1 is mostly built (the old part A), so it lands first at little cost.

**Drawing B: plain steps (only if the owner picks it; not in the table until then).**
- The window has four rows, and the checklist becomes "Where it stands": one plain sentence per step.
- Sentences: a part step shows its `One concern` cell without "Part n:"; other steps are written plain by rule `story-writing`. Old cells are not reworded: a changed cell opens a done step again (`spec-parts.js:reconciled`).
- The boxes stay tickable. A step can wait for the owner: the story's `needs` line of that step (`steps.js`, `askLine`) shows at it.
- Files: `scripts/dashboard/story-data.js`, `dashboard-src/story/Checklist.jsx`, `Sections.jsx`, `story.css`. Where `stands` goes there: the drawing.

## Spec values
1. The window's top explains the story in five rows: "What it is", "Why", "How it works for you", "What changes", "Where it stands". "The text comes from the spec once there is one, and is updated when the spec changes." Per row, the first that has text:

| Row | Sources in order |
|---|---|
| What it is | `What it is:`; the spec's `Feature:` (note a); the description of value 9 when it is not split |
| Why | `Why:`; the spec's `Goal:` (note a); sentence 1 of a split `about` |
| How it works for you | `How it works for you:` only |
| What changes | `What changes:`; sentence 2 of a split `about` |
| Where it stands | never written, always computed (value 2) |

- Split: an `about` of exactly two sentences that is not the spec's Feature and Goal. Such a text is never split.
- Note a: `Feature:` and `Goal:` are used only when the story has no `about`, or its `about` is that text.

2. "Where it stands" is computed on the server. The first row that fits wins:

| Order | State | Words |
|---|---|---|
| 1 | finished | "Finished 2 days ago." or "Closed, not built." |
| 2 | waits: question, blocker, round cap | "It waits for your answer." / "It is blocked until you answer." / "It waits for your choice." |
| 2 | waits: look, merge | "It waits for your look." / "It waits for your merge." |
| 2 | waits: codex, proposal | "A change waits to be collected." / "A proposal waits for your decision." |
| 3 | merge queued | "Ready, the merge is queued." |
| 4 | stage merge, red check | "A check failed." |
| 5 | stage merge, open lines | "Some steps are still open." |
| 6 | on hold | "On hold: <reason>.", else "On hold until <dd-mm>.", else "On hold until another story is finished.", else "On hold." No story number. |
| 7 | spec reopened (`critiqued` newer than `spec-agreed`) | "The plan is being changed." |
| 8 | parts partly done, nobody at work | "Part 1 of 2 is done, the next one has not started." |
| 9 | stage | idea "An idea, not planned yet.", todo "Planned, not started.", spec "The plan is being written.", tests "Tests are being written.", building "Being built.", checks "Being checked.", look "Waits for your look.", merge "Ready to be merged." |

In row 9, parts partly done add "Part 1 of 2 is done."

3. A row without text is left out, with its label. This replaces "No description yet.": the window shows at least Where it stands.
4. Plain language: no file names, no story numbers, at most two short sentences per written line.
   - Writers: rule `feature-spec` says it beside the four lines; the critic (`spec-reviewer`) reports a missing, stale or unplain line.
   - Spec lines and `about` show whole; the window cuts and drops nothing of them.
   - A filed text gives its first two sentences of prose. Its tables, lists and rest go whole under "Notes for the builders".
   - One sentence splitter serves this and the split of value 1. No new gate.
5. The window reads the spec each time it is opened (the story's branch first, `specText`), so a changed line shows at once. The spec is the one the story's `critiqued` or `spec-agreed` fact names.
6. Pictures, documents and the other sections of the window stay as they are.
7. `story idea` takes `--about` (today it drops it silently). `story idea` and `story add` never refuse; they print the `Next:` line of Flow 4 when there is no description. Asked for: two sentences, what is wrong today and what you get.
8. `story accept <id>` of a story without a description exits 1, changes nothing and prints the line of Flow 5. `accept --about` saves the text in the same change. In Away the proposal is not refused; the real accept later is.
9. One helper, "has a description": `about` that does not repeat the title, else the agreed spec's Feature and Goal (window only), else the filed text that does not, else nothing. So `--why` counts. "Repeats the title" means the title, the whole title or its first sentence, ignoring end punctuation and spaces, or a text ending "…" that the title starts with. Notes that only repeat the title are left out.
10. Agreeing a spec writes `about` when it has none or one that repeats the title or an earlier agreed version (`keepAbout`): from `Why:` and `What changes:` when the spec has them, else Feature and Goal as today.
11. The status line says `story set <id> --about …` for an accepted story without a description, never for an idea. It stays out of Needs you.
12. Old stories are not rewritten by hand, so they lack rows. With a two-sentence `about` and no spec: Why, What changes, Where it stands; no What it is, no How it works for you. The four lines are written for accepted stories that have a spec, #1314 first, as a small text task after part 2.
13. Whoever changes the Spec values of an open spec adds or updates the four lines in the same commit. The "Spec values changed" message (`spec-ready.js`) adds "check the four head lines too".

Filing callers: by command (main conversation, agents, skills, issue intake) the story is saved and the `Next:` line shows when needed. `setup.js` passes `--about "No skill covers <need> yet. You get one written for this project."`, cut to 400. In-process filers and the dashboard form are unchanged.

## Touches
**Files and callers**:

| Part | Pull request | Code and text files |
|---|---|---|
| 1 | one | `scripts/story/text.js`, `scripts/dashboard/story-data.js`, `scripts/story/spec-agree.js`, `scripts/story/spec-ready.js`; `rules/feature-spec.md`, `agents/spec-reviewer.md` |
| 2 | one | `scripts/dashboard/story-data.js`, `dashboard-src/story/Sections.jsx`, `dashboard-src/story/Story.jsx`, `dashboard-src/story/story.css`, the built assets |
| 3 | first | `scripts/story/cli-inbox.js`, `scripts/story/inbox.js`, `scripts/story/cli.js`, `scripts/story/ends.js`; `skills/orchestrate/list.md` |
| 3 | second | `scripts/install/setup.js`, `scripts/story/drift.js`, `scripts/dashboard/needs.js`; `rules/story-writing.md`, `skills/regroup/SKILL.md` |

Callers: `storyData` by `dashboard/server.js`; `Details` by `Story.jsx`; `keepAbout` by `spec-agree.js:run`; the message of `assess` by `cards.js` and `spec-agree.js`; `inbox.js:idea` by in-process filers (they pass no `about`); `storyDrift` by `dashboard/data.js` and `story/status.js`.
**Gone or changed**: changed `spec head template` (1); changed `Spec values changed message` (1); gone `No description yet.` (2); changed `Details` (2); changed `story accept` (3); changed `no-description` (3).
**Old tests**: the table is in `docs/specs/real-descriptions-data.md`.

**Lanes**: `story`, `dashboard`, `unit`.
**Build items**: 14, so part PRs.
**In flight**: PR #685 changes `rules/feature-spec.md` (size limit) and lands before part 1. #1314 and #1299 edit none of the code files above; checked by their spec and PR list only.

## Alternatives and non-goals
| Option | Result |
|---|---|
| Rows from today's `Feature`, `Goal`, `Flow` only | rejected: commands, file names, agent words |
| A copy of the lines in the story | rejected: it goes stale |
| Four plain head lines read live; old stories use `about` | chosen |
| Refuse a filing without a description | rejected: callers and tests break; `accept` is the gate |

## Design probe
Uncovered: "tips wait for your answer" style detail in Where it stands: Not included, the words are computed. A "look" card reads `row.about` itself: Not included.
General form: one function from story and spec to the rows; the board card could use it later.
Wins: part 2 alone gives Why, What changes and Where it stands to every story with a two-sentence `about`.
Cost: four sentences per new spec; one more command when `--about` is forgotten.
Changeability: the sources and the computed words stand in `story-data.js`; the head-line reader in `text.js`.
Loop: a filing or a spec change opens it; the critic, the changed-values message and `accept` notice a gap; the four lines in that commit or `--about` close it.

## Rollout
No new state field and no migration: `about` exists. A spec without the four lines works. Reverting a part's commit undoes it.

## Contract
| What | Change |
|---|---|
| "Spec values changed" message | gains "check the four head lines too" |
| Spec head | new, optional: `What it is:`, `Why:`, `How it works for you:`, `What changes:` |
| `GET /api/state/story/<id>` | gains `explain: { what, why, how, changes, stands }`, a row without text left out; `own` is empty where nothing is known; `notes` stays |
| Window | `[data-win-details]` stays; each row is `[data-explain="<field>"]` |
| `story accept`, `story idea` | take `--about`; `accept` can exit 1 |
| `add`, `idea` output | one added `Next:` line |
| `no-description` command | `story set <id> --about …`, out of the needs list |

## Test plan
Journey panel (`test/story/story-panel.test.js`):
  1. Spec with the four lines on the story's branch → five rows with those texts, whole; a changed line shows on the next read.
  2. No spec, two-sentence `about` → Why, What changes, Where it stands. One sentence → What it is, Where it stands. Nothing known → Where it stands.
  3. Spec without the four lines, `about` none or its Feature and Goal → Feature is What it is, Goal is Why, nothing split.
  4. Filed text with three sentences and a table → two sentences in What it is, the whole under "Notes for the builders".
  5. Where it stands: each row of value 2's table, and two that fit at once take the lower order.
  6. Pictures and documents unchanged.
Journey real description (`test/story/real-description.test.js`):
  1. `idea` with `--about` or `--why` → no `Next:` line; `add --about` the same.
  2. Without, or equal to the title → saved, `Next:` names that id.
  3. Refused: `accept` without a description → exit 1, the line, stories unchanged; `accept --about` → accepted and saved in one change; over 400 characters or equal to the title → refused; in Away → proposed.
  4. Status line: accepted story without a description → the command; an idea → none; nothing in the needs list.
  5. Agreed spec: an `about` equal to the title is written over, from Why and What changes when there; one set by hand stays.
  6. Changed Spec values → the message ends with the head-line words.
Rules (unit tests): `repeatsTitle` with punctuation, first sentence, "…", empty text; the sentence splitter.
Test files: `test/story/story-panel.test.js`, `test/story/real-description.test.js`

## Critique
Critic: spec-reviewer 26-12 at 6e6a80c1, 8 findings
- 1: declined: no spec change; the story is set to kind fix, so it needs a spec.
- 2: → Spec value 10: `keepAbout` reads the new lines; value 1: Feature and Goal are never split.
- 3: → Spec value 13: the changed-values message asks for the four lines.
- 4: → Spec value 2: the state table and its order.
- 5: → Spec value 7: filing is one later part (## Parts); the old part G is gone.
- 6: → Spec value 12: which rows an old story lacks.
- 7: → Spec value 2: computed on the server; ## Contract: field names, `[data-win-details]` stays.
- 8: → Spec value 4: one splitter; tables and lists to the notes; lines and `about` whole.

First read, at fc832085, 5 findings, all kept: values 8, 9, 11, 10, 9.


## Status
Done: spec, both critic reads taken (unattended). Part 1's old half: tests first 448f68a6, built by Codex, not collected, not looked at here: `repeatsTitle` and `keepAbout`'s title rule hold.
Next: drawing, `Targets:` and `Way:`; the owner's yes; collect the Codex work; finish part 1; build part 2.

Open: drawing A (five rows, checklist as today) or B (plain steps). Recommended: A, then B as its own story if the steps still read badly.
