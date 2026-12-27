<!-- template: spec v4 -->
# First round before a spec draft (#1406)
Feature: No spec is drafted before the owner's first round or their saved words
Targets: none (no screen change)
Goal: the owner is asked what they want before a spec is written, not after it.
Concepts: problem premature solution; design entry gate (definition of ready); implementation none known; code precondition on an agent start
What it is: A check that holds a spec draft until your answer to a short first round is on the story.
Why: the rule is text only, its own rules say two orders, and nothing reads it (see `first-round-data.md`, "Root cause").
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

## The check

`firstRound` in `scripts/story/spec-ready.js` (no new module), with two pass lists. Signature and details: `first-round-data.md`.

| Passes when | Spec agent start, day list | Night list |
|---|---|---|
| a `decision` log entry carries `firstRound` | yes | yes |
| the story is an active red-main repair (`red-main.md`) | yes | yes |
| the spec has an `Owner: agreed` line | yes | yes |
| a `tests-written` or `built` fact | yes | yes |
| a `critiqued` or `spec-agreed` fact, or a `## Critique` section (another clone has no facts) | yes | no |
| the kind needs no tests (`needsTests`) | yes | no |

Which story needs what, and the refusal line: `first-round-data.md`.

| Where | Effect |
|---|---|
| Start of `spec-writer` and `spec-reviewer` (`storyReasons`, also `story can-start`) | day list: refused; `spec-writer` joins `gatedRoles`, so its brief names a story |
| While unattended: start of `test-writer`, `builder`, `codex` (same function) | night list, any kind: refused; a `tests-written` or `built` fact passes |
| Also on the night list | the night `--ready` row, `spec-ready --unattended`, the step text of `steps-plan.js` |
| A lost start being recovered (`agents-status-recover.js:73`, `recovering`), any role | not checked |
| A draft the main conversation wrote itself | caught at the critic start |
| `story orchestrate --ready`, unattended | every not-started story that does not pass, of any kind or route: `needs your answer: questions wait for you` |
| `story orchestrate --ready`, by day | the same row for a story with no spec or no critic |
| `--ready` row of a marked, not-started story | ends with `your words: "<source, clipped>"`, so a wrong record is seen |

An error in the check lets the start pass with a warning, as `readRefusal` does.

## Night and Away: the question rule

| Step | What |
|---|---|
| Before the night phrase | first questions of every planned story, then specs and critiques, then ONE answer session |
| After the phrase | show `--ready`, ask only what is still open, keep the 10-minute timer |
| When the answer session ends | the recommended answers are taken, screens too, and stand in the report |
| Never taken | for a first round that was not answered (that story waits: no draft, no build); for loosening a safety check |
| Collected | a waiting question goes on the story's `needs` line (other lines kept); skill `questions` asks it after the night |

In a night run this replaces today's waiting for big screen changes and hard decisions; Away keeps it (`modes.md` "Unattended", first bullet). Drops, declines and `wont-do` are not spec points and stay as they are.

The exact new `PREPARATION` line: `first-round-data.md`; `preparation.md` carries the same rule.
When the run starts by the hour is #1415's.

## `spec-ready --agreed` while unattended
It writes `Owner: agreed`, which lets a risky story start at night (`riskyHeld`). While unattended it needs a recorded answer of yours, newer than the critic's read; an `orchestrator` or `unattended:` entry is none. Check, line and limit: `first-round-data.md`.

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
9. "Every first round ends with the question whether to assess the approach, screen or result: yes or no, recommended answer first with its reason, every story. A yes starts skill assess at that point (approach before the build, screen or result after it). Away: the recommended answer is taken. Replaces the suggestion only for choices that are costly to undo."

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | the mark, the start check, the route guard | 4 |
| B | the waiting text and the unattended yes | 3 |
| C | the question rule in the preparation and the rule texts, the assess question | 3 |

Build order: A, B, C.

## Touches
**Files and callers**

| Part | File | Change | Callers |
|---|---|---|---|
| A | `scripts/story/spec-ready.js` | `firstRound`, both lists, its line | `start-list.js`, `ready-list.js`, `spec-agree.js`, `steps-plan.js` |
| A | `scripts/hooks/start-list.js` `storyReasons` | the reason for both spec roles and, unattended, `test-writer`, `builder`, `codex`; not when `recovering` | `agents-status-recover.js` `startGates`, `canStart` |
| A | `scripts/lib/own-agents.js` `gatedRoles` | `spec-writer` added | `agent-gates.js`, `agents-status.js`, `start-list.js` |
| A | `scripts/story/log-types.js`, `cli-inbox.js` | `--first-round`, a flag with no value, needs `--kind decision` and `--source` | `management.js` `logEntry` |
| A | `scripts/story/route.js` `chooseRoute` | a `firstRound` entry is not the decision that lowers a risky route | `card save` |
| B | `scripts/story/ready-list.js` `rowOf` | the waiting row, the quoted words | `orchestrate.js`, `guided-collab.js`, `work/cli.js` |
| B | `scripts/story/spec-agree.js` `run` | both unattended refusals | `cli-more.js` |
| B | `scripts/story/steps-plan.js` `textOf` (`spec-answered`) | at night without a first round: `needs your answer: questions wait for you`, not `spec-ready --unattended` | `trickster next`, session start |
| C | `scripts/story/ready-list.js:14` `PREPARATION` | the question rule | `guided-collab.js`, `work/cli.js` |

Texts (C): `rules/feature-spec.md` (one order: round, draft, critic, Q&A; no net growth, the file is over its size limit), `skills/feature-build/SKILL.md` step 1, `skills/orchestrate/list.md` (step 3 and "No spec: draft it now"), `idea.md` step 4, `preparation.md`, `modes.md` "Prep", `modes.md` "Unattended" first bullet, `skills/questions/SKILL.md` needs row, `skills/hotfix/SKILL.md` step 1.

Assess question (value 9, C): `rules/feature-spec.md`, `skills/feature-build/SKILL.md`, `skills/assess/SKILL.md`, `docs/specs/assess.md`; no code. A yes is a step on the story ("Assess the approach", "Assess the screen" or "Assess the result"), for fixes too, so it stays open until run; the approach is assessed before the spec's yes.

**Gone or changed**: gone `"suggest assess for a costly-to-undo choice"` (C); changed `"a Fix has none"` (C); changed `"Draft first: before round 1"` (C); changed `"No spec: draft it now"` (C); changed `PREPARATION` (C)

**Old tests**: the table in `first-round-data.md`

**Lanes**: those the files select
**Build items**: 10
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
- At night also: a story with only a critique or an unattended yes; its builder, test-writer and Codex job too, of any kind.
- Another clone has no facts: the spec's `## Critique` section passes a spec agent's start.
- An older pinned copy refuses `--first-round` as an unknown flag and checks nothing.

## Contract
- New: `story log <id> --kind decision --first-round`, the refusal lines, the row `needs your answer: questions wait for you`, `your words:` on a row.
- Changed: a `spec-writer` brief names a story; `spec-ready --agreed` and `--unattended`, and `test-writer`, `builder`, `codex` starts, can be refused while unattended; the preparation line; the `--source` of unattended choices.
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
Journey first-round-build (`test/story/start-list.test.js`):
  1. Refused: night run on, a chore with no mark → `builder`, `test-writer`, `codex` refused with the line
  2. With the mark, with a `built` fact, or recovering → passes
Rule route-guard (`test/story/work-router.test.js`): a risky card with only a `firstRound` entry → `--route normal` still refused
Journey unattended-yes (`test/story/spec-ready-unattended-yes.test.js`, new: `spec-ready-agreed.test.js` has 244 lines):
  1. Night run on, no decision since the critic → `--agreed` and `--unattended` refused, file unchanged
  2. Refused: only an `orchestrator` or `unattended:` decision; a later `pass=builder` fact changes nothing
  3. A decision with `--source` → `--agreed` writes the line
Rules (unit tests): the two pass lists of `firstRound`; the assess question in the rule and in `feature-build` (`test/docs/assess-skill.test.js`).
Test files: `test/story/start-list.test.js`, `test/story/work-router.test.js`, `test/story/ready-list.test.js`, `test/story/before-build.test.js`, `test/story/spec-ready-unattended-yes.test.js`, `test/story/phase4-tests-first.test.js`, `test/lib/unattended-prep.test.js`, `test/lib/night-start.test.js`, `test/docs/spec-ready-docs.test.js`, `test/docs/assess-skill.test.js`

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
Critic: spec-reviewer 27-12 at 19f2727a5, 4 findings
- 1: the written step command was refused without `--serves` and a Done-when line → Spec value 9; `skills/feature-build`
- 2: a yes on a fix, or to the approach, left no step → Spec value 9; rule `feature-spec`, "Assess"
- 3: an approach assessment could not reach the spec → Spec value 9; skill `assess`, "Report"
- 4: "only the owner starts it" against the Away answer → Spec value 9; both assess texts and the rule
Owner: agreed 27-12, values ff75bea1, main 50da02319

## Status
Done: spec, critic, your yes; a builder's read at 30fe260aa (6 findings, all taken). Spec value 9 came after the yes: critic read at 19f2727a5, 4 findings, all taken.
Tests first: the branch's `Tests first: first round` commit; 18 tests fail until the code.
Built: A, B, C and the fix round for those 4 findings on the branch.
Next: review.
Open: nothing.
