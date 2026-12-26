<!-- template: spec v4 -->
# First round before a spec draft (#1406)
Feature: No spec is drafted before the owner's first round or their saved words
Targets: none (no screen change)
Goal: the owner is asked what they want before a spec is written, not after it.
Concepts: problem premature solution; design entry gate (definition of ready); implementation none known; code precondition on an agent start
What it is: A check that holds a spec draft until your answer to a short first round is on the story.
Why: the rule is text only, its own rules say two orders, and nothing reads it (see "Root cause").
How it works for you: you get 1 to 3 questions before any draft; before a night you answer the first rounds, then one session for all spec points.
What changes: a draft starts from your words; a night builds only what you were asked about.
Who: the owner, at each new spec; the main conversation and the spec agents meet the check.
Flow:
  1. Main conversation asks 1 to 3 questions (goal, what you get, what stays out) → the owner answers, or an earlier message of theirs already does.
  2. Main conversation records it: `story log <id> --kind decision --first-round --source "<their words>" "<what>"` → the story log shows the decision.
  3. It starts `trickster:spec-writer` or commits its own draft, then starts `trickster:spec-reviewer` → the start passes.
  4. Without step 2 the start is refused with one line that names step 2.
  5. Before a night, it asks each story's first round, writes specs and critiques for all planned stories, then asks all their points in one session → the preparation ends and nothing more is asked until the end.
Who can do what: only the main conversation records the decision (`fact-guard.js` already refuses a subagent's `--kind decision`); a subagent puts the questions in its hand-off.
Created / changed: one mark `firstRound` on an ordinary `decision` log entry; nothing else is stored.
Ends / cleanup: it ends with the story list; nothing to sweep.
Settings: none (the owner's answer says always).
Notifications: the refusal, the first rounds, the one answer session.
Reuse: `--idea` marks a decision the same way (`scripts/story/log-types.js` `decision`, `owner-ideas.js`); `storyReasons` (`scripts/hooks/start-list.js`); `rowOf` and `PREPARATION` (`scripts/story/ready-list.js`); `factsOf` and `critiqueOf` (`scripts/story/spec-ready.js`); skill `questions`.
Not included: judging whether the answers are good; a new record kind; a setting to switch it off; a refusal at the moment a file is written; the night's plan by the hour (#1415, `docs/specs/night-by-the-hour.md` on `feature/a-1415-night-by-the-hour`).
Open questions: none.

## Root cause

| Cause | Where |
|---|---|
| Nothing checks it: `spec-writer` has no start gate and may name no story; `spec-reviewer` checks only old points; `spec-ready` asks for critic and `Owner:` line only | `lib/own-agents.js` `gatedRoles`, `hooks/start-list.js` `storyReasons`, `story/spec-ready.js` `assess` |
| Two orders in one rule: "Scope round ... before its draft" and "Draft first: before round 1, draft" | `rules/feature-spec.md` |
| Ways out: "a Fix has none"; "nothing left to ask, no round", judged by the one who skips | `rules/feature-spec.md` "Scope round" |
| The accept step names one Q&A round, not its place before the draft | `skills/orchestrate/list.md`, `skills/hotfix/SKILL.md` step 1 |
| The night starts "the spec and critic of the spec first rows" with no question asked | `skills/orchestrate/preparation.md` step 3, `modes.md` "Prep" |

## The check

`firstRound(store, item)` in `scripts/story/spec-ready.js` (no new module), with two pass lists. "Unattended" means night run or Away.

| Passes when | Spec agent start, day row | Night row, `spec-ready --unattended` |
|---|---|---|
| a `decision` log entry carries `firstRound` | yes | yes |
| the spec has an `Owner: agreed` line | yes | yes |
| a `tests-written` or `built` fact | yes | yes |
| a `critiqued` or `spec-agreed` fact, or a `## Critique` section (another clone has no facts) | yes | no |
| the kind needs no tests (`needsTests`) | yes | no |

| Story | What applies |
|---|---|
| Feature, or a fix that changes how something works | the round |
| Repair that only restores agreed behaviour | no questions; the mark's source is the agreement: `"docs/specs/<x>.md value <n>: <text>"` |
| Hotfix or fix the owner reported | their report is the saved message; record it, ask nothing more |
| Fix trickster or an agent found that changes behaviour | the round |
| Tiny route | no exemption; by day with no spec draft it never meets the check |

| Where | Effect |
|---|---|
| Start of `spec-writer` and `spec-reviewer` (`storyReasons`, also `story can-start`) | refused; `spec-writer` joins `gatedRoles`, so its brief names a story |
| A lost start being recovered (`agents-status-recover.js:73`, `recovering`) | not checked |
| A draft the main conversation wrote itself | caught at the critic start |
| `story orchestrate --ready`, unattended | every not-started story that does not pass, of any kind or route: `needs your answer: questions wait for you` |
| `story orchestrate --ready`, by day | the same row for a story with no spec or no critic |
| `--ready` row of a marked, not-started story | ends with `your words: "<source, clipped>"`, so a wrong record is seen |

Refusal line: `#<id>: no first round: ask 1-3 questions (goal, what you get, what stays out), then: trickster story log <id> --kind decision --first-round --source "<their words; a repair: docs/specs/<x>.md value <n>: <text>>" "<what>"`

An error in the check lets the start pass with a warning, as `readRefusal` does.

## Night and Away: the question rule

| Step | What |
|---|---|
| 1. First rounds | each story's, before its draft |
| 2. Specs | a spec and a critic read for every planned story that passed |
| 3. One answer session | all their points at once; it ends the preparation |
| After it | every open point takes the recommended answer, screens too, and stands in the report |
| Only loosening a safety check | waits |
| A first round never answered | that story waits; no default, no draft, no build |
| Collected | a waiting question goes on the story's `needs` line (other lines kept); skill `questions` asks it after the night |

In a night run this replaces today's waiting for big screen changes and hard decisions; Away, with no preparation before it, keeps it (`modes.md` "Unattended", its first bullet); drops, declines and `wont-do` are not points of a spec and stay as they are.
`PREPARATION` and `preparation.md` carry this rule. When the run starts by the hour is #1415's.

## `spec-ready --agreed` while unattended
It writes `Owner: agreed`, which lets a risky story start at night (`riskyHeld`).

| Part | What |
|---|---|
| Check | unattended: `--agreed` needs a `decision` entry on that story with `--source`, newer than its spec's last `critiqued` fact (no fact here: the critic commit's time) |
| Line | `#<id>: unattended and no answer of yours is recorded since the critic read this spec: record it (trickster story log <id> --kind decision --source "<their words>" "<what>"), or use --unattended` |
| Kept | `--still-right`, and `--agreed` by day |

Limit: the main conversation writes the entry; it must quote words, and nothing proves they were a yes.

## Use cases
- Owner files a story and wants to be asked before a draft → Spec value 1
- Owner already wrote what they want → Spec value 2
- A fix changes how something works → Spec value 3
- A repair only brings agreed behaviour back → Spec value 6
- Owner answers all points in one session before leaving → Spec value 4
- Owner leaves with a question open → Spec value 7
- Owner was not there for a changed spec → Spec value 5
- Owner wants to see which words opened a story → Spec value 8
- Owner wants a draft refused the moment the file is written → Not included

## User journeys
First and daily:
- 1. spec start refused 2. owner answers the round 3. decision recorded 4. start passes → test: first-round
Failure and recovery:
- 1. night run meets an unasked story 2. row says questions wait 3. asked after the night 4. draft starts → test: first-round-night
Another person or machine: none: same as First and daily above
Leaving and off: none: there is no switch and nothing stays running

## Spec values
1. "Always, or your words: no spec draft starts before the owner's answer to a short first round (1 to 3 questions: goal, what you get, what stays out) or a saved message of theirs that already answers it"
2. "trickster refuses the draft otherwise"
3. "also for fixes that change how something works"
4. Each story's first round comes before its draft; then specs and critiques for all planned stories, then one answer session for all their points; that ends the preparation.
5. While unattended, `--agreed` needs a recorded answer of the owner's, newer than the critic's read.
6. "A repair that only brings agreed behaviour back needs no first round; it names the old agreement."
7. After the preparation every open point takes the recommended answer, also for screens; only loosening a safety check waits. A story whose first round was never answered still waits.
8. The `--ready` row shows the quoted words.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the mark and the start check | 3 |
| B | the `--ready` rows and the unattended yes | 3 |
| C | the question rule in the preparation and the rule texts | 2 |

## Touches
**Files and callers**

| Part | File | Change | Callers |
|---|---|---|---|
| A | `scripts/story/spec-ready.js` | `firstRound`, both lists, its line | `start-list.js`, `ready-list.js`, `spec-agree.js` |
| A | `scripts/hooks/start-list.js` `storyReasons` | the reason for the two spec roles, not when `recovering` | `agents-status-recover.js` `startGates`, `canStart` |
| A | `scripts/lib/own-agents.js` `gatedRoles` | `spec-writer` added | `agent-gates.js`, `agents-status.js`, `start-list.js` |
| A | `scripts/story/log-types.js`, `cli-inbox.js` | `--first-round`, a flag with no value, needs `--source` | `management.js` `logEntry` |
| B | `scripts/story/ready-list.js` `rowOf` | the waiting row, the quoted words | `orchestrate.js`, `guided-collab.js`, `work/cli.js` |
| B | `scripts/story/spec-agree.js` `run` | both unattended refusals | `cli-more.js` |
| C | `scripts/story/ready-list.js:14` `PREPARATION` | the question rule | `guided-collab.js`, `work/cli.js` |

Texts (C): `rules/feature-spec.md` (one order: round, draft, critic, Q&A; no net growth, the file is over its size limit), `skills/feature-build/SKILL.md` step 1, `skills/orchestrate/list.md` (step 3 and "No spec: draft it now"), `idea.md` step 4, `preparation.md`, `modes.md` "Prep", `modes.md` "Unattended" first bullet, `skills/questions/SKILL.md` needs row, `skills/hotfix/SKILL.md` step 1.

**Gone or changed**: changed `"a Fix has none"` (C); changed `"Draft first: before round 1"` (C); changed `"No spec: draft it now"` (C); changed `PREPARATION` (C)

**Old tests**

| Test file | Do | What | Part |
|---|---|---|---|
| `test/story/start-list.test.js` | update | the roles that need a story | A |
| `test/story/brief-names-story.test.js`, `points-net.test.js` | update if the start passes the hook (not tried) | the story gets the decision first | A |
| `test/story/ready-list.test.js` | update | "writes its spec first" rows get the decision | B |
| `test/story/spec-ready-agreed.test.js` | keep | by day | B |
| `test/docs/spec-ready-docs.test.js` | update | lines 21-26: "a Fix has none" | C |
| `test/lib/unattended-prep.test.js` | update | the preparation line | C |

**Lanes**: those the files select
**Build items**: 8
**In flight**: #1288 (`fix/a-1288-red-main`) may change `cards.js`, `cli.js` and the steps files; none is edited here. It lands first. #1415 builds its plan on this question rule and lands after. The step folded in from #1409 is the `--agreed` section.

## Alternatives and non-goals

| Option | Why not |
|---|---|
| Stronger rule text only | that is what failed |
| Any `decision` entry counts as the round | round caps, looks and unattended choices write them too |
| A saved time of the owner's last message, for `--agreed` | a new record; a message is no answer |
| Refuse at the write of `docs/specs/*.md` | a path names no story |

## Design probe
Uncovered: a main conversation that records words the owner never said: Spec value 8 shows them. A story filed during a night: Spec value 7.
General form: one mark on the decision log, one function; a later gate that needs the owner's words can read the same mark.
Wins: no more drafts redone after the first question.
Cost: one short round per story; no agent, no GitHub call.
Changeability: the pass rules live in `firstRound`.
Loop: a refused start or a waiting row opens it; the recorded decision closes it; the `needs` line shows it open.

## Rollout
- No migration: an old entry has no mark.
- Refused once, until marked: a story with an uncritiqued draft at the update.
- Refused once too: a story whose answers are unmarked `decision` entries (#1406 itself).
- At night also: a story with only a critique or an unattended yes.
- Another clone has no facts: the spec's `## Critique` section passes a spec agent's start.
- An older pinned copy refuses `--first-round` as an unknown flag and checks nothing.

## Contract
- New: `story log <id> --kind decision --first-round`, the refusal lines, the row `needs your answer: questions wait for you`, `your words:` on a row.
- Changed: a `spec-writer` brief names a story; `spec-ready --agreed` and `--unattended` can be refused while unattended; the preparation line.
- Kept: `--still-right`, the other rows.

## Test plan
Journey first-round (`test/story/start-list.test.js`):
  1. Main conversation starts `spec-writer` with no mark → refused with the line, nothing recorded
  2. It records the decision → `spec-writer` and `spec-reviewer` start
  3. Refused: a subagent's `--first-round` → fact-guard's existing line, no entry
  4. Refused: any other `decision` entry → still refused
Journey first-round-night (`test/story/ready-list.test.js`):
  1. Night run on, a chore and a critiqued story with no mark → `needs your answer: questions wait for you`
  2. With the mark → the row goes on and shows the quoted words
Journey unattended-yes (`test/story/spec-ready-agreed.test.js`):
  1. Night run on, no decision since the critic → `--agreed` and `--unattended` refused, file unchanged
  2. A decision with `--source` → `--agreed` writes the line
Rules (unit tests): the two pass lists of `firstRound`.
Test files: `test/story/start-list.test.js`, `test/story/ready-list.test.js`, `test/story/spec-ready-agreed.test.js`, `test/lib/unattended-prep.test.js`, `test/docs/spec-ready-docs.test.js`

## Critique
Critic: spec-reviewer 26-12 at 1872698e9, 8 findings
- 1: first rounds, then specs and critiques, then one answer session → Spec value 4, 7
- 2: `--agreed` held by a recorded answer, no message-time record → Spec value 5
- 3: unattended rows ask for the mark whatever kind or route → Spec value 4
- 4: two pass lists → Spec value 4, 7
- 5: a repair passes with the old agreement as source → Spec value 6
- 6: the quoted words are shown → Spec value 8
- 7: missing Touches and Parts → Spec value 1; "Touches", "Parts"
- 8: rollout groups, other clone, recovery → Spec value 2; "Rollout", "The check"
Owner: agreed 26-12, values 18d895bd, main f47d7d2de

## Status
Done: spec changed after the critic. Not tried: no test or code run.
Next: the owner's yes.
Open: none.
