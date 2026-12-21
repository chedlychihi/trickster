<!-- template: spec v4 -->
# Job cards good enough for agents (#895)

Feature: a saved job card holds what a builder needs, so it does not guess: a 3-line brief, numbered steps with files and tests, the traps that apply, a worktree of its own and the design around the change. `story card save` refuses a gap and names it.
Targets: none (no screen changes).

## Goal

- Owner 11-12, product priority 3. Evidence: #884 a builder guessed how to move 30 old tests; builders missed timeouts, lanes and spec sections 6 times; #890 a builder built in the session worktree and approximated "+N more" as 4 chips.

## Today (checked 21-12)

| Owner answer | Exists | Missing |
|---|---|---|
| Brief: goal, why now, done-when | `## Problem`, `## Done`, `## You'd accept when` (`cards.js` `SECTIONS`) | the 3 opening lines |
| Numbered steps: file, function, test | `## Build`: one bullet per change naming its file (rule only, not checked); `buildItems` counts numbered lines | numbers and test required; `review` reads only `-` / `*` bullets |
| Traps and playbook lines | builders read rule `agent-traps`; the team playbook is named at session start (`welcome.js`) and "read only the card and traps" keeps builders off it | the card's picked lines; builders read the playbook |
| Branch and fresh worktree | `card brief` prints the branch; rules line 2 says a worktree in the scratchpad | the card names no path; nothing refuses the session's checkout |
| Design around it | `## Spec values` (word for word), `## Compare list` appended by the brief | use cases, user journeys |
| Reuse by file | the spec's `Reuse:` line; skill `reuse-first` | a line on the card |
| Save refuses gaps, naming them | `Cards.check` names missing sections; `Card is missing: …` | the new items |
| Findings feed playbook or traps | rule `playbook-loop`: lesson home, `traps add`; `verdict --classes`; open story #982 | reviewer findings named as a source |

## Use cases

- A builder starts a job and knows the goal, the reason and the finish from the first 3 lines → Spec value 1
- A builder changes the named files step by step and proves each with its test → Spec value 2
- A builder avoids a known mistake, because the line that applies is on its card → Spec value 3
- A builder works in its own worktree, never in the session's checkout → Spec value 3
- A builder or a Codex job reads the use cases and journeys it must match → Spec value 4
- The orchestrator saves a card with a gap and is told each gap by name → Spec value 5
- A clone on any work profile writes the same card and is asked for the same things → Spec value 6
- A reviewer finds the same or an important mistake and later builders get it → Spec value 7
- A builder or test-writer reads the project's team playbook at the start of a job → Spec value 7

## User journeys

First and daily:
- 1. orchestrator writes the card 2. `card save` accepts it and adds the spec's use cases and journeys 3. `card brief` prints branch and worktree → test: card-gaps
Failure and recovery:
- 1. a card lacks the brief, a step's file or `test:`, `Traps:` or `Worktree:` 2. save refuses and names each, nothing written 3. fixed card saves → test: card-gaps
- 1. `Worktree:` is the main checkout or a folder inside it 2. save refuses → test: card-gaps
Another person or machine:
- 1. a clone on profile `light` 2. the same card is asked for the same things and refused for the same gaps → test: card-gaps
Leaving and off:
- 1. a card saved before the update 2. `codex run` and `card show` work as before → test: card-gaps

## Spec values

Owner Q&A 11-12 and 21-12, word for word:

1. "BRIEF: every card opens with 3 lines: goal (what changes for the user), why now (root cause or owner decision), done-when."
2. "STEPS: numbered steps, each naming the file and function to change and the test that proves it; the test-writer drafts them, the orchestrator checks them."
3. "CONTEXT on every card: the project traps and playbook lines that apply; the exact branch and a fresh worktree path;"
4. "the design around it (use cases, user journeys, owner decisions) so builders do not approximate; reuse pointers by file."
5. "CHECK: story card save refuses a card missing the brief, numbered steps with files, traps or worktree, naming what is missing;"
6. 21-12, replaces the 11-12 line "strictness is a profile setting (light: brief + steps only)": "why would job cards be different for modes. i though thius was about the job card it self witha  structure breif no?" One card structure for every work profile.
7. "Owner addition: redundant or important findings by reviewers feed the builders' playbook (the team playbook builders already read) or a trap, through the #893 lesson-home rule (trap if checkable, else a playbook line, owner yes)." 21-12: "Builders read the playbook".

## Card shape

One structure for every work profile; no setting turns a check off.

| Where | Content | Checked by save |
|---|---|---|
| First 3 non-blank lines (a `# ` title may precede) | `Goal:`, `Why now:`, `Done when:`, each with text | yes |
| `## Build` | `N.` lines at the margin, each holding its backticked file, function, change and `test: <file or name>` or `test: none: <why>` on that one line; indented text continues, an indented list line is refused | number, a file before `test:`, `test:` |
| `## Context` | `Traps:` lines from `rule:agent-traps` and the team playbook, or `none: <why>` | yes |
| `## Context` | `Worktree: <absolute path>` outside the main checkout | `--for builder` and `either`; never `codex` |
| `## Context` | `Reuse: <file:function>` or `new: none exists` | no (rule text) |
| `## Use cases`, `## User journeys` | `card save` replaces both with the story's spec text, each spec headed `From <path>:`; the story's own specs, else the parent's (a part story); no spec: left as typed | never typed |
| Existing sections | unchanged | as today |

## Reading the playbook

| Reader | Change |
|---|---|
| builder (`agents/builder.md`, `job-card.md` rules line 1) | reads the team playbook (`playbook.team`, when the file exists) with the traps, before the card's work |
| Codex job (`codex-prompt-rules.md`) | the same: a Codex job is a builder |
| test-writer (`agents/test-writer.md`) | the same: it writes the tests, and playbook lines bind test files (here: a literal timeout, a lane entry) |
| other agents | unchanged |

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | The check: brief and steps, `## Context`, review | 3 |
| B | What save and brief carry: design sections, worktree line | 3 |
| C | Texts: card rules, agents, playbook, lesson source | 4 |
| D | Test cards, lane and change note | 3 |

One branch, one PR, in this order: the rows of `## Build items`.

## Build items

| Item | Build |
|---|---|
| A1 | `scripts/story/card-gaps.js` (new; `cards.js` is at 229 lines): brief and step gaps, named like `Build: step 2 names no file`; `cli-cards.js` `check` and `save` call it |
| A2 | same file: `## Context` gaps; the worktree test by real paths (`outside`, moved from `scripts/codex/jobs.js` to `scripts/lib/main-checkout.js`); `card check` takes `--for` (default `either`) |
| A3 | `scripts/story/cards.js`: `bulletsOf` also reads `N.` lines at the margin; `review` matches a step's files before `test:` only, so the changed test alone never meets it |
| B1 | `cli-cards.js` `save`: drop both headings, append every spec `findSpecs` returns (`sectionOf`), after route and checks |
| B2 | `cards.js` `brief`: a `Worktree: <path>` line from the card, omitted with `--cloud`; `scripts/codex/jobs.js` strips the line from the job's card |
| B3 | `skills/orchestrate/job-card.md` rules line 2: the brief's `Worktree:` path, else the path filled there today |
| C1 | `job-card.md` sections (brief, numbered steps, `## Context`) and rules line 1; `skills/codex/codex-prompt-rules.md`: read the playbook |
| C2 | `agents/test-writer.md`: read the playbook; where it runs, its hand-off file holds `## Steps` (draft) to check and paste; where none runs, the orchestrator writes the steps |
| C3 | `agents/builder.md`: read the playbook with the traps; work in the brief's `Worktree:`; follow the numbered steps |
| C4 | `rules/playbook-loop.md`: a class seen twice in verdicts, or an important finding, goes to the lesson home |
| D1 | `test/helpers/card.js` (new): `fullCard(text)` completes a fixture's card (brief, numbered Build lines with a file and `test: none: fixture`, `## Context` with a path in the temp folder); each fixture that saves a card calls it |
| D2 | `trickster.config.json`: `card-gaps.test.js` joins a lane, unless a folder pattern already selects it |
| D3 | `docs/changes/895-job-cards.md` |

## Touches

| What | Files |
|---|---|
| Product code | `scripts/story/card-gaps.js` (new), `cards.js`, `cli-cards.js`, `scripts/lib/main-checkout.js`, `scripts/codex/jobs.js`, `scripts/codex/review.js` (imports `outside`) |
| Product texts | `skills/orchestrate/job-card.md`, `skills/codex/codex-prompt-rules.md`, `agents/test-writer.md`, `agents/builder.md`, `rules/playbook-loop.md` |
| Callers of `Cards.check` | `cli-cards.js` (changes), `scripts/codex/jobs.js` (the check stays section-only, so saved cards still run) |
| Readers of `## Build` | `review` (changes), `route.js` `buildItems` and `routeOf` (already read numbered lines) |
| Old tests, fixtures | about 30 files and helpers get a `fullCard` call, a line or two each; card bodies, Files lists and what they assert stay. Cards written with `saveCard` directly skip the check and stay |
| Guards | `test/docs-neutral.test.js`, `test/fewer-tokens.test.js` |
| Lanes | the files above reach `story`, `unit` and `codex`; the full suite at ship finds a missed fixture |
| In flight | #830 edits other lines of `agents/builder.md` and `agents/test-writer.md`: it lands first. #1135 (PR #575) edits `cards.js` and `cli-cards.js` and moves the tests; it merges last: find tests by file name, and it moves `card-gaps.test.js` with the rest. #934 shares no file |

## Alternatives and non-goals

- Not chosen: a new `## Steps` section (`## Build` already is the change list; review, route and night size read it).
- Not chosen: hand-copied use cases and journeys (copied by save, so never approximated).
- Not chosen: an off switch or a per-profile level (owner 21-12: one structure); it would have spared the ~30 test edits.
- Not included: checking that a function name exists, or that trap lines are the right ones; a hook on the builder's working folder (#327); automatic lesson proposals from verdicts (#982).

## Design probe

Uncovered: a card written for a main-conversation (Light) build is the same card; a fix with no spec sections gets none copied; a card with no matching trap says `none: <why>`.
General form: one gap list (`check`) that names what is missing; the design comes from the spec, never retyped.
Wins: fewer guessed builds and fix rounds now; later #982 can propose the `Traps:` lines.
Cost: a few more card lines per story; the playbook read on each builder and test-writer start (here about 7 KB); about 30 test files touched once.
Changeability: a new card field is one line in `card-gaps.js`, one in `job-card.md` and one in `test/helpers/card.js`.

## Rollout

No state or config change. Cards already saved keep working; the new items are asked at the next save. An older pinned copy checks sections as today.

## Contract

- `card check` / `card save`: new `Card is missing: …` entries; `## Build` must be numbered.
- `card check` takes `--for`. No new config key.
- `card brief` adds a `Worktree:` line when the card names one, never with `--cloud`; its first line is unchanged.
- A saved card ends with the spec's `## Use cases` and `## User journeys`.

## Test plan

Journey card-gaps (`card-gaps.test.js`, in `test/journeys/`, or its area folder once #1135 is in), new, in the `Tests first:` commit; real CLI, temp project with spaces and non-ASCII letters, check on:
1. A full card saves; `card show` holds the spec's use cases and journeys, replaced after the spec changes; `card brief` prints the worktree (fails: not there).
2. Refused: no brief, an unnumbered step, a step without file or `test:`, no `Traps:`, no `Worktree:` → each named, nothing written (fails: saves).
3. Refused: `Worktree:` relative, the main checkout, a worktree inside it, the same path in another letter case (fails: saves).
4. A `light` clone is refused the same gaps. `--for codex` needs no `Worktree:`; `--cloud` and a Codex job carry none.
5. Old card: saved with bullets, `card show` works and `codex run` accepts it (guard).
Rules (unit tests): `review` reports an unmet numbered step, also when only its test file changed (fails: silent); builder, test-writer, card rules and Codex rules name the team playbook, and none says the card and traps are all a builder reads (fails).
Test files: `card-gaps.test.js`

## Open questions

None.

## Critique

Critic: spec-reviewer 895-spec-reviewer at 2adea25, 8 findings

- Finding 1 (light card is not brief + steps only): taken, owner 21-12: one structure for every profile; the `cardCheck` knob is gone.
- Finding 2 (review passes a step on its test alone): taken: one-line step, files before `test:`, indented list lines refused (A3, unit case).
- Finding 3 (`Worktree:` reaches Codex and cloud): taken: asked for `builder` and `either`, stripped for Codex, omitted with `--cloud`, rules path as fallback, `card check --for`.
- Finding 4 (design copy stale or typed): taken: save always replaces both, headed by spec path; a part story gets the parent's when it has none. Copying by save: recommended answer, owner's standing instruction.
- Finding 5 (fixture rewrite): declined as written: it needs an off switch, against owner 21-12; taken in part: one shared helper completes fixture cards (D1).
- Finding 6 (#1135 moves the tests): taken: tests named by file, `codex/review.js` added.
- Finding 7 (who drafts without a test-writer): the orchestrator (recommended answer, owner's standing instruction).
- Finding 8 (builders do not read the playbook): owner 21-12: "Builders read the playbook"; test-writer and Codex too. Findings: one rule line, #982 stays separate (recommended answer).

Also by recommended answer: each step names a file and `test:`, and save checks both.
Owner: agreed 21-12, values ee8e7654, main 5c943acd5

## Status

Draft 21-12, owner answers in, no open question. Spec only; no code, no tests.
