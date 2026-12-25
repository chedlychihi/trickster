<!-- template: spec v4 -->
# A new story gets a real description (#1356)

Feature: a story's description says what is wrong today and what you get
Targets: none (no screen change by `ui.files`; one new line of words in the story window)
Goal: the story window never shows the title a second time as the description.
Concepts: problem duplicated information; design empty state; implementation derived description with fallback; code `about` (`scripts/story/extras.js`), `filed` (`scripts/dashboard/plain-words.js`), `describe` (`scripts/dashboard/story-data.js`), `aboutOf` (`dashboard-src/board/data.js`)
Who: whoever files or accepts a story (main conversation, agents, owner), and everyone reading the dashboard.
Use case: a story filed with one text shows that text as title and as description.

Flow:
  1. Someone runs `story idea` or `story add` and the story has no description → it is saved, and the output adds `Next: trickster story set <id> --about "<what is wrong today>. <what you get>."`
  2. Someone runs `story accept <id>` on such an idea → exit 1, nothing changes, and it prints `#<id> has no description: trickster story accept <id> --about "<what is wrong today>. <what you get>."`
  3. The reader opens a story with no description → "No description yet." stands under Details.
Who can do what: filing is never refused; `accept` stays the main conversation's and asks for a description.
Created / changed: `about` on the story, by `idea --about`, `add --about`, `accept --about`, `set --about` or an agreed spec.
Ends / cleanup: none
Settings: none
Notifications: none
Reuse: `extras.js:applyBrief` (400 characters), `plain-words.js:filed`, `text.js:wholeTitle`, `drift.js:storyDrift`, `spec-agree.js:keepAbout`; new: one "has a description" helper and `repeatsTitle` in `scripts/story/text.js`.
Not included: bulk filling of old stories; a sentence count check; a new dashboard form field; the board card and the "look" card.
Open questions: none open; see `## Status`.

## Use cases
- A person or agent files a story by command → Spec value 1
- Someone takes an idea in → Spec value 2
- A reader opens a story without a description → Spec value 4
- An old story in any project gets its description → Spec value 5

## User journeys
First and daily:
- 1. File with `--about`. 2. Accept. 3. The window shows those two sentences. → test: real description
Failure and recovery: accept without a description is refused and names the command; running it accepts. → test: real description
Another person or machine: none: same as First and daily above.
Leaving and off: none: there is nothing to switch off.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | what counts as a description, and the window | 3 |
| B | filing and accepting ask for one | 4 |
| C | the status line | 1 |
| D | the texts teach it | 1 |

## Spec values
1. `story idea` takes `--about` (today it drops it silently). `story idea` and `story add` never refuse; they print the `Next:` line when the story has no description.
2. `story accept <id>` of a story without a description exits 1, changes nothing and prints the line in Flow 2. `accept --about` saves the text in the same change. In Away the proposal is not refused (its `--about` is saved with it); the real accept later is.
3. One helper, "has a description": `about` that does not repeat the title, else `filed(details, title)` that is not empty and does not repeat it. So `--why` counts. The filing line, `accept`, the window and the status line all use it. "Repeats the title" follows the board's rules (`aboutOf`): the title, the whole title or its first sentence, ignoring end punctuation and spaces, and a text ending "…" that the title starts with.
4. The window's description: `about` that does not repeat the title, else the agreed spec's Feature and Goal, else the filed text that does not, else "No description yet." The builders' notes are left out when they only repeat the title.
5. An old story needs nothing run: agreeing its spec writes `about` from the spec when it has none or one that repeats the title (`keepAbout`). Until then an accepted one shows on the status line, and accepting an idea asks for one.
6. The status line says `story set <id> --about …` for an accepted story without a description, never for an idea. It stays out of Needs you.

Filing callers:

| Caller | Result |
|---|---|
| Main conversation and agents by command (skills `orchestrate`, `regroup`, `setup`, `takeover`, `assess`, issue intake in `orchestrate/batch.md`) | saved, `Next:` line when needed |
| `scripts/install/setup.js` (runs `story add`) | passes `--about "No skill covers <need> yet. You get one written for this project."`, cut to 400 |
| In-process filers: `gap-place.js`, `lanes/history.js`, `round-cap.js`, `verdict-lows.js`, `learn-apply.js`, `retro.js`, `retro-log.js`, `track-todo.js`, `takeover/plan.js` | unchanged, nothing printed |
| Dashboard form (`dashboard/server.js`) | unchanged, the owner's words |

## Touches
**Files and callers**: `scripts/story/cli-inbox.js` (`idea`), `scripts/story/inbox.js:idea` (callers above pass no `about`), `scripts/story/cli.js` (`add`), `scripts/story/ends.js` (`accept` and its usage text), `scripts/story/text.js`, `scripts/story/drift.js:18` (read by `dashboard/data.js`, `story/status.js`), `scripts/dashboard/needs.js:85-88`, `scripts/dashboard/story-data.js:describe`, `scripts/story/spec-agree.js:63-66`, `scripts/install/setup.js`, `rules/story-writing.md` (24 of 40 lines), `skills/orchestrate/list.md` (filing step and step 2; under 6 KB, about 200 bytes free), `skills/regroup/SKILL.md:34`.
**Gone or changed**: changed `story accept` (B); changed `no-description` (C); changed `keepAbout` (A).
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/next-start.test.js` | update | line 132: the idea gets `--why` before line 136 accepts it | B |
| `test/story/test-audit-offer.test.js` | update | line 134: the idea gets `--why` before line 135 accepts it | B |
| `test/story/track-todo.test.js` | update | line 36: the idea gets `--why` before line 39 accepts it | B |
| `test/story/put-into.test.js` | keep | `accept` by an agent and in Away, neither asks for a description | B |
| `test/dashboard/plan-panel-tiles.test.js` | update | lines 128 to 135: no "without a description" drift row in the Plan tile | C |
| `test/story/findings.test.js` | keep | accepts an idea filed with `--why` | B |
| `test/story/plan-features.test.js` | keep | accepts an idea filed with `--why` | B |
| `test/story/work-router-journey.test.js` | keep | accepts an idea filed with `--why` | B |
| `test/unit/story-management.test.js` | keep | accepts an idea filed with `--why` | B |
| `test/story/gaps-run-22-12-unattended.test.js` | keep | the round cap's answer word, not this command | B |
| `test/story/guardrails-answers.test.js` | keep | the round cap's answer word, not this command | B |
| `test/story/guardrails-threats.test.js` | keep | the round cap's answer word, not this command | B |
| `test/story/start-list.test.js` | keep | a hint that names the command | B |
| `test/story/story-agent-guard.test.js` | keep | an agent is refused before the description is asked | B |
| `test/story/story-pipeline.test.js` | keep | a hint that names the command | B |
| `test/unit/story-management-skills.test.js` | keep | a text that names the command | B |

No test found by search asserts the whole output of `add`, `idea` or `accept`.
**Lanes**: the new test file is in `story`; old ones in `story` and `dashboard`.
**Build items**: 9: the helper; window; `keepAbout`; `idea --about`; `Next:` line; `accept`; `setup.js`; status line and Needs you; the texts.
**In flight**: no open PR (`gh pr list`, 26-12). `fix/a-1299-decision-while-agents-work` edits none of these files.

## Alternatives and non-goals
- Refuse the filing itself: about 900 filing calls in 362 test files, and each caller breaks. Rejected.
- Only print at filing: nothing holds anyone to it. `accept` is the gate: few calls, one place.

## Design probe
Uncovered: a "look" card reads `row.about` itself: Not included. A logged command is cut at 300 characters: the printed command puts `--about` last.
General form: one helper for "has a description".
Wins: accepted stories read well.
Cost: one more command when `--about` is forgotten.
Changeability: what counts as a description stands in one place.
Loop: opens at filing without a description; `accept` asks for it, the status line shows it, `story set --about` or the agreed spec closes it.

## Rollout
`about` already exists in the state; no migration. Reverting the commit undoes it.

## Contract
Changed: `story accept` can exit 1; `accept` and `idea` take `--about`; one added output line on `add` and `idea`; the `no-description` command is `story set <id> --about …` and leaves the needs list. Kept: stored fields, filing exit codes.

## Test plan
Journey real description (`test/story/real-description.test.js`):
  1. `idea` with `--about` or `--why` → no `Next:` line; `add --about` the same.
  2. Without, or equal to the title → saved, `Next:` names that id.
  3. Refused: `accept` without a description → exit 1, the line, stories unchanged; `accept --about` → accepted and saved in one change; over 400 characters or equal to the title → refused, nothing changed; in Away → proposed.
  4. Status line: accepted story without a description → `story set <id> --about`; an idea → none; nothing in the needs list.
  5. Window: one-line filing and a long title cut with "…" → "No description yet.", no notes; details that say more → shown.
  6. Agreed spec: an `about` equal to the title is written over; one set by hand stays.
Rules (unit tests): `repeatsTitle` with punctuation, first sentence, "…", empty text.
Test files: `test/story/real-description.test.js`

## Critique
Critic: spec-reviewer 26-12 at fc832085, 5 findings
- 1: → Spec value 2: `accept` is the gate and takes `--about`; filing never refuses.
- 2: → Spec value 3: one helper for every place, `--why` counts.
- 3: → Spec value 6: the status line uses the helper, accepted stories only, out of Needs you.
- 4: → Spec value 5: an `about` that repeats the title counts as missing.
- 5: → Spec value 3: the board's title rules; old tests, lane and the setup text are named.
Owner: recommended answers, unattended 26-12, values 053bae4a, main 9fc70490c

## Status
Done: spec, critic findings taken; tests first: 448f68a6 (part A). Next: build part A. Build items: 9 (over 8, so part PRs may be suggested).
Recommended options taken (owner asleep): (1) old stories filled at spec agreement, no bulk run; (2) words "No description yet."; (3) no sentence count check; (4) in-process filers and the dashboard form unchanged.
In `list.md` the filing step gains `--about "<two sentences>"` and step 2 says `accept` needs a description; `story-writing.md` gains one line: whoever files gives `--about`, two plain sentences, what is wrong today and what you get.
