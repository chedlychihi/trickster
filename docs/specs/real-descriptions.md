<!-- template: spec v4 -->
# The story window explains the story (#1356)

Feature: the story window explains a story in five plain parts
Targets: pending, the drawing from the ux-reviewer
States: no spec; spec with the four lines; no description at all; finished story
Goal: a reader cannot understand a story from its window without opening the spec.
What it is: The story window explains each story in a few plain lines.
Why: Today you have to open a long plan to understand what a story is about.
How it works for you: You open a story and read what it is, why, how you use it, what changes and where it stands.
What changes: You can follow every story without reading its plan.
Concepts: problem duplicated information; design progressive disclosure, empty state; implementation derived view with fallback; code `describe` (`scripts/dashboard/story-data.js`), `aboutSpec`, `filed` (`scripts/dashboard/plain-words.js`), `about` (`scripts/story/extras.js`), `Details` (`dashboard-src/story/Sections.jsx`)
Who: everyone reading the dashboard, the owner first; writers are whoever files a story or writes its spec.
Flow:
  1. The reader opens a story → the top of the Story tab shows What it is, Why, How it works for you, What changes, Where it stands.
  2. A part has no text → its row is not there, no heading and no placeholder.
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
- A reader opens a story that has no spec yet → Spec value 3
- A spec changes and the reader needs the new text → Spec value 5
- A person or agent files or accepts a story → Spec value 8
- An old story in any project is opened → Spec value 10
- A reader wants to understand the steps → Spec value 12

## User journeys
First and daily:
- 1. Open a story with an agreed spec. 2. Read the five parts. → test: panel
Failure and recovery:
- 1. Open a story without spec or description. 2. Only Where it stands. 3. Set a description. 4. It appears. → test: panel
Another person or machine:
- 1. The spec stands only on the story's branch. 2. The window reads it from there. → test: panel
Leaving and off: none: there is nothing to switch off.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The title no longer stands there twice | 3 |
| B | The story window explains the story | 4 |
| C | New specs carry the four plain lines | 2 |
| D | Accepting an idea asks for a description | 2 |
| E | Filing a story asks for a description | 3 |
| F | The status line names a story without one | 1 |
| G | Steps have plain names (only if the owner picks it) | 1 |

Each part ships alone, in this order. Part B is what the owner looks at.

## Spec values
1. The window's top explains the story in five parts: "What it is", "Why", "How it works for you", "What changes", "Where it stands". "The text comes from the spec once there is one, and is updated when the spec changes." Sources, per row, first that has text:

| Row | From the spec's head | Without that line |
|---|---|---|
| What it is | `What it is:` | the description of value 9, unless it is split into Why and What changes |
| Why | `Why:` | sentence 1 of an `about` of exactly two sentences |
| How it works for you | `How it works for you:` | no row |
| What changes | `What changes:` | sentence 2 of that `about` |
| Where it stands | never written | always computed (value 2) |

2. "Where it stands" is computed from what the window already knows: the stage of its stage bar, the part steps and whether it waits. It names no other story and no part by name.

| State | Words |
|---|---|
| idea, todo | "An idea, not planned yet." / "Planned, not started." |
| spec, tests, building | "The plan is being written." / "Tests are being written." / "Being built." |
| checks, look, merge | "Being checked." / "Waits for your look." / "Ready to be merged." |
| on hold | "On hold." |
| finished | the words the window's head already uses (`Now.jsx:endedWords`) |
| 2 or more parts | "Part 1 of 2 is done." added |
| waits for the owner | "It waits for your answer." added |

3. A row without text is left out, with its label. This replaces "No description yet.": the window shows at least Where it stands.
4. Plain language: no file names, no story numbers, at most two short sentences per row.
   - Writers: rule `feature-spec` says it beside the four lines; the critic (`spec-reviewer`) reports a missing, stale or unplain line as a finding.
   - The window shows at most the first two sentences of any row. The rest of a filed text stays under "Notes for the builders".
   - No new gate and no filter that silently drops a row.
5. The window reads the four lines from the spec each time it is opened (the story's branch first, `specText`). Nothing is copied, so a changed spec shows at once. The spec is the one the story's `critiqued` or `spec-agreed` fact names.
6. Pictures, documents and the other sections of the window stay as they are.
7. `story idea` takes `--about` (today it drops it silently). `story idea` and `story add` never refuse; they print the `Next:` line of Flow 4 when the story has no description. What is asked for is two sentences: what is wrong today, what you get. No more.
8. `story accept <id>` of a story without a description exits 1, changes nothing and prints the line of Flow 5. `accept --about` saves the text in the same change. In Away the proposal is not refused; the real accept later is.
9. One helper, "has a description": `about` that does not repeat the title, else the agreed spec's Feature and Goal (window only), else the filed text that does not, else nothing. So `--why` counts. "Repeats the title" means the title, the whole title or its first sentence, ignoring end punctuation and spaces, or a text ending "…" that the title starts with. Notes that only repeat the title are left out.
10. An old story needs nothing run and nothing rewritten by hand: its two-sentence `about` shows as Why and What changes. Agreeing a spec writes `about` from Feature and Goal when it has none or one that repeats the title (`keepAbout`).
11. The status line says `story set <id> --about …` for an accepted story without a description, never for an idea. It stays out of Needs you.
12. Steps (the checklist lines) come from the Parts table's `One concern` cell (`spec-parts.js`). New specs write that cell in plain words (part C, no code). Part G, only if picked: the window drops the leading "Part B:". Old specs are not reworded: a changed cell opens a done step again (`spec-parts.js:reconciled`).

Filing callers:

| Caller | Result |
|---|---|
| Main conversation and agents by command (skills `orchestrate`, `regroup`, `setup`, `takeover`, `assess`, issue intake in `orchestrate/batch.md`) | saved, `Next:` line when needed |
| `scripts/install/setup.js` (runs `story add`) | passes `--about "No skill covers <need> yet. You get one written for this project."`, cut to 400 |
| In-process filers: `gap-place.js`, `lanes/history.js`, `round-cap.js`, `verdict-lows.js`, `learn-apply.js`, `retro.js`, `retro-log.js`, `track-todo.js`, `takeover/plan.js` | unchanged, nothing printed |
| Dashboard form (`dashboard/server.js`) | unchanged, the owner's words |

## Touches
**Files and callers**:

| Part | Code and text files |
|---|---|
| A | `scripts/story/text.js`, `scripts/dashboard/story-data.js`, `scripts/story/spec-agree.js` (built by Codex, to collect) |
| B | `scripts/dashboard/story-data.js`, `dashboard-src/story/Sections.jsx`, `dashboard-src/story/Story.jsx`, `dashboard-src/story/story.css`, plus the built assets |
| C | `rules/feature-spec.md`, `agents/spec-reviewer.md` |
| D | `scripts/story/ends.js`, `skills/orchestrate/list.md` |
| E | `scripts/story/cli-inbox.js`, `scripts/story/inbox.js`, `scripts/story/cli.js`, `scripts/install/setup.js`; `rules/story-writing.md`, `skills/regroup/SKILL.md` |
| F | `scripts/story/drift.js`, `scripts/dashboard/needs.js` |
| G | `dashboard-src/story/Checklist.jsx` plus the built assets |

Callers: `story-data.js:storyData` is called by `dashboard/server.js`; `Details` by `Story.jsx`; `keepAbout` by `spec-agree.js:run`; `inbox.js:idea` by the in-process filers (they pass no `about`); `drift.js:storyDrift` by `dashboard/data.js` and `story/status.js`.
**Gone or changed**: changed `Details` (B); gone `No description yet.` (B); changed `spec head template` (C); changed `story accept` (D); changed `no-description` (F).
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/real-description.test.js` | update | the three expects of "No description yet." become an empty text | B |
| `test/dashboard/window-read.test.js` | update | formatted details: open "Notes for the builders" first | B |
| `test/dashboard/window-words.test.js` | keep | an agreed spec without the four lines and no `about` still shows its Feature | B |
| `test/story/next-start.test.js` | update | line 132: the idea gets `--why` before it is accepted | D |
| `test/story/test-audit-offer.test.js` | update | line 134: the same | D |
| `test/story/track-todo.test.js` | update | line 36: the same | D |
| `test/story/put-into.test.js` | keep | `accept` by an agent and in Away asks for no description | D |
| `test/story/findings.test.js`, `plan-features.test.js`, `work-router-journey.test.js`, `test/unit/story-management.test.js` | keep | accept ideas filed with `--why` | D |
| `test/story/gaps-run-22-12-unattended.test.js`, `guardrails-answers.test.js`, `guardrails-threats.test.js` | keep | the round cap's answer word, not this command | D |
| `test/story/start-list.test.js`, `story-pipeline.test.js`, `test/unit/story-management-skills.test.js` | keep | name the command in a text | D |
| `test/story/story-agent-guard.test.js` | keep | an agent is refused before the description is asked | D |
| `test/dashboard/plan-panel-tiles.test.js` | update | lines 128 to 135: no "without a description" drift row | F |

**Lanes**: `story`, `dashboard`, `unit`.
**Build items**: 16, so part PRs.
**In flight**: PR #685 changes `rules/feature-spec.md` (size limit) and lands before part C. #1314 (`feature/a-1314-hotfix-suggestion`) and #1299 edit none of the code files above; checked by their spec and PR list only.

## Alternatives and non-goals
| Option | Result |
|---|---|
| Build the rows from today's `Feature`, `Goal`, `Flow` | rejected: they hold commands, file names and agent words |
| Copy the four lines into the story at each yes | rejected: a second copy goes stale |
| Four plain head lines, read live; old stories use `about` | chosen: four sentences per new spec, none per old story |
| Refuse a filing without a description | rejected: each filing caller and many tests break; `accept` is the gate |

## Design probe
Uncovered: "tips wait for your answer" style detail in Where it stands: Not included, the words are computed. A "look" card reads `row.about` itself: Not included.
General form: one function from story and spec to the rows; the board card could use it later.
Wins: part B alone gives Why, What changes and Where it stands to every story with a two-sentence `about`.
Cost: four sentences per new spec; one more command when `--about` is forgotten.
Changeability: the sources stand in one table in `story-data.js`; the computed words in `Sections.jsx`.
Loop: a filing without a description or a spec draft opens it; the critic, `accept` and the status line notice a gap; the spec or `story set --about` closes it, read live.

## Rollout
No new state field and no migration: `about` exists. A spec without the four lines works. Reverting a part's commit undoes it.

## Contract
| What | Change |
|---|---|
| Spec head | new, optional: `What it is:`, `Why:`, `How it works for you:`, `What changes:` |
| `GET /api/state/story/<id>` | gains the rows' texts; `own` is empty where nothing is known |
| `story accept`, `story idea` | take `--about`; `accept` can exit 1 |
| `add`, `idea` output | one added `Next:` line |
| `no-description` command | `story set <id> --about …`, out of the needs list |

## Test plan
Journey panel (`test/story/story-panel.test.js`):
  1. Spec with the four lines on the story's branch → five rows with those texts; a changed line shows on the next read.
  2. No spec, two-sentence `about` → Why, What changes, Where it stands; no other labels.
  3. No spec, one-sentence `about` → What it is and Where it stands. Nothing known → Where it stands alone.
  4. A line with three sentences → two shown. Filed text only → What it is, the whole under "Notes for the builders".
  5. Where it stands: each state of Spec value 2, parts 1 of 2, waiting for the owner.
  6. Pictures and documents unchanged.
Journey real description (`test/story/real-description.test.js`):
  1. `idea` with `--about` or `--why` → no `Next:` line; `add --about` the same.
  2. Without, or equal to the title → saved, `Next:` names that id.
  3. Refused: `accept` without a description → exit 1, the line, stories unchanged; `accept --about` → accepted and saved in one change; over 400 characters or equal to the title → refused; in Away → proposed.
  4. Status line: accepted story without a description → the command; an idea → none; nothing in the needs list.
  5. Agreed spec: an `about` equal to the title is written over; one set by hand stays.
Rules (unit tests): `repeatsTitle` with punctuation, first sentence, "…", empty text.
Test files: `test/story/story-panel.test.js`, `test/story/real-description.test.js`

## Critique
Critic: spec-reviewer 26-12 at fc832085, 5 findings
- 1: → Spec value 8: `accept` is the gate and takes `--about`; filing never refuses.
- 2: → Spec value 9: one helper, `--why` counts.
- 3: → Spec value 11: the status line uses the helper, accepted stories only, out of Needs you.
- 4: → Spec value 10: an `about` that repeats the title counts as missing.
- 5: → Spec value 9: the title rules; old tests and the setup text are named.

The owner then corrected the scope on 26-12: Spec values 1 to 6 and 12 are new and not yet read by a critic.

## Status
Done: spec rewritten. Part A: tests first 448f68a6, built by Codex, not collected, not looked at here.

| Part A piece | Holds? |
|---|---|
| `repeatsTitle`, `keepAbout` | yes, unchanged |
| `describe` | yes; part B extends it and drops the words "No description yet." |

Next: drawing and `Targets:`; the critic; the owner's yes; collect part A; build part B.

Open, with a recommendation:
1. Steps: plain `One concern` cells only, or also drop "Part B:" in the window (part G)? The drawing shows both. Recommended: plain cells only, since pull requests and job cards name the letters.
2. Specs already open: add the four lines now or when each next changes? Recommended: when it next changes, except the hotfix spec, whose builder adds them now because it is the owner's example.
