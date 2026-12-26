<!-- template: spec v4 -->
# First round before a spec draft (#1406)
Feature: No spec is drafted before the owner's first round or their saved words
Targets: none (no screen change)
Goal: the owner is asked what they want before a spec is written, not after it.
Concepts: problem premature solution; design entry gate (definition of ready); implementation none known; code precondition on an agent start
What it is: A check that holds a spec draft until your answer to a short first round is on the story.
Why: the rule is text only, its own rules say two orders, and nothing reads it (see "Root cause").
How it works for you: you get 1 to 3 questions before any draft; after a night run you get the collected ones.
What changes: a draft starts from your words; a night builds only what you were asked about.
Who: the owner, at each new spec; the main conversation and the spec agents meet the check.
Flow:
  1. Main conversation asks 1 to 3 questions (goal, what you get, what stays out) → the owner answers, or an earlier message of theirs already does.
  2. Main conversation records it: `story log <id> --kind decision --first-round --source "<their words>" "<what>"` → the story log shows the decision.
  3. It starts `trickster:spec-writer` or commits its own draft, then starts `trickster:spec-reviewer` → the start passes.
  4. Without step 2 the start is refused with one line that names step 2.
Who can do what: only the main conversation records the decision (`fact-guard.js` already refuses a subagent's `--kind decision`); a subagent puts the questions in its hand-off.
Created / changed: one mark `firstRound` on an ordinary `decision` log entry; the time of the owner's last chat message in the state folder.
Ends / cleanup: both live and end with the story list and the state folder; nothing to sweep.
Settings: none (the owner's answer says always).
Notifications: none beyond the refusal and the question round.
Reuse: `--idea` marks a decision the same way (`scripts/story/log-types.js` `decision`, `owner-ideas.js`); `storyReasons` (`scripts/hooks/start-list.js`); `rowOf` (`scripts/story/ready-list.js`); `factsOf` (`scripts/story/spec-ready.js`); `notTheOwner` (`scripts/lib/not-the-user.js`); skill `questions` for the collected ones.
Not included: judging whether the answers are good; a new record kind; a setting to switch it off; a refusal at the moment a file is written.
Open questions: the three under "Open questions".

## Root cause

| Cause | Where |
|---|---|
| Nothing checks it: `spec-writer` has no start gate and may name no story; `spec-reviewer` checks only old points; `spec-ready` asks for critic and `Owner:` line only | `lib/own-agents.js` `gatedRoles`, `hooks/start-list.js` `storyReasons`, `story/spec-ready.js` `assess` |
| Two orders in one rule: "Scope round ... before its draft" and "Draft first: before round 1, draft" | `rules/feature-spec.md` |
| Ways out: "a Fix has none"; "nothing left to ask, no round", judged by the one who skips | `rules/feature-spec.md` "Scope round" |
| The accept step names one Q&A round, not its place before the draft | `skills/orchestrate/list.md` step 3, `skills/hotfix/SKILL.md` step 1 |
| The night starts "the spec and critic of the spec first rows" with no question asked | `skills/orchestrate/preparation.md` step 3, `modes.md` "Prep" |

## The check

`firstRound(store, item)` in `scripts/story/spec-ready.js` (no new module). It passes when one of these holds:

| Passes when | Why |
|---|---|
| a `decision` log entry carries `firstRound` | the round or the saved words |
| a `critiqued`, `spec-agreed`, `tests-written` or `built` fact | the story is already past its first draft (old and running work) |
| the kind needs no tests (`needsTests`) | chores and the like keep today's way |

| Story | What applies |
|---|---|
| Feature, or a fix that changes how something works | the round |
| Hotfix or fix the owner reported | their report is the saved message; record it, ask nothing more |
| Fix trickster or an agent found | the round |
| Tiny route | no exemption; with no spec draft it never meets the check |

| Where | Effect |
|---|---|
| Start of `spec-writer` and `spec-reviewer` (`storyReasons`, also `story can-start`) | refused; `spec-writer` joins `gatedRoles`, so its brief names a story |
| A draft the main conversation wrote itself | caught at the critic start |
| `story orchestrate --ready` | a row with no spec or no critic and no pass reads `needs your answer: questions wait for you` |

Refusal line: `#<id>: no first round: ask 1-3 questions (goal, what you get, what stays out) or quote their saved words: trickster story log <id> --kind decision --first-round --source "<their words>" "<what>"`

An error in the check lets the start pass with a warning, as `readRefusal` does.

## At night

| Step | What |
|---|---|
| Preparation | for each "questions wait for you" row, write `story set <id> --needs "First round: <questions, each with a recommendation>"`, keeping the other needs lines |
| Timeout or "skip" | never takes a recommended answer for a first round; no `--first-round` from it |
| During the night | no draft, no critic, no build for that story |
| After the night | skill `questions` asks the `needs` lines; an answer is recorded with `--first-round`, then the line is cleared |

## `spec-ready --agreed` while unattended
It writes `Owner: agreed`, which lets a risky story start at night (`riskyHeld`).

| Part | What |
|---|---|
| Record | the owner-message hook (`scripts/hooks/guided-collab.js`) saves the time of each message `notTheOwner` passes, in the state folder |
| Check | night run or Away, and no such message after the spec file's last commit on the branch: `--agreed` is refused, nothing written |
| Line | `#<id>: unattended and no message from you since this spec changed: use --unattended, or wait for their answer` |
| Kept | `--unattended`, `--still-right`, and `--agreed` by day |

Limit: it proves that the owner wrote after the change, not that the message was a yes.

## Use cases
- Owner files a story and wants to be asked before a draft → Spec value 1
- Owner already wrote what they want → Spec value 2
- A fix changes how something works → Spec value 3
- A night run meets a story nobody asked about → Spec value 4
- Owner was not there for a changed spec → Spec value 5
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
4. At night, a story they were never asked about: "Questions wait for you": no draft; the questions are collected and asked in the round after the night; the night builds only what was already talked through.
5. `--agreed` is refused while unattended unless the owner's own message came after the spec's last change (recommended, open question 1).

## Touches
**Files and callers**

| File | Change | Callers |
|---|---|---|
| `scripts/story/spec-ready.js` | `firstRound` and its line | `start-list.js`, `ready-list.js` |
| `scripts/hooks/start-list.js` `storyReasons` | the reason for the two spec roles | `agents-status-recover.js` `startGates`, `canStart` |
| `scripts/lib/own-agents.js` `gatedRoles` | `spec-writer` added | `agent-gates.js`, `agents-status.js`, `start-list.js` |
| `scripts/story/ready-list.js` `rowOf` | the night row | `orchestrate.js`, `guided-collab.js`, `work/cli.js` |
| `scripts/story/log-types.js`, `cli-inbox.js` | `--first-round`, a flag with no value, needs `--source` | `management.js` `logEntry` |
| `scripts/story/spec-agree.js` `run` | the unattended refusal | `cli-more.js` |
| `scripts/hooks/guided-collab.js` | saves the message time | `hooks/hooks.json` |

Texts: `rules/feature-spec.md` (one order: round, draft, critic, Q&A; no net growth, the file is over its size limit), `skills/feature-build/SKILL.md` step 1, `skills/orchestrate/list.md` step 3, `preparation.md`, `modes.md` "Prep", `skills/questions/SKILL.md` needs row, `skills/hotfix/SKILL.md` step 1.

**Gone or changed**: changed `"a Fix has none"` (rule); changed `"Draft first: before round 1"` (rule)

**Old tests**

| Test file | Do | What |
|---|---|---|
| `test/story/start-list.test.js` | update | the roles that need a story |
| `test/story/brief-names-story.test.js`, `points-net.test.js` | update if the start passes the hook (not tried) | the story gets the decision first |
| `test/story/ready-list.test.js` | update | "writes its spec first" rows get the decision |
| `test/story/spec-ready-agreed.test.js` | keep | by day |

**Lanes**: those the files select
**Build items**: 4
**In flight**: #1288 (`fix/a-1288-red-main`) is being built and may change `cards.js`, `cli.js` and the steps files; none is edited here. It lands first; check again before the build. The step folded in from #1409 is the `--agreed` section.

## Alternatives and non-goals

| Option | Why not |
|---|---|
| Stronger rule text only | that is what failed |
| Any `decision` entry counts | round caps, looks and unattended choices write them too |
| A hook records question-tool answers | any question would count; more code |
| Refuse at the write of `docs/specs/*.md` | a path names no story |

## Design probe
Uncovered: a main conversation that records words the owner never said: Not included (the same trust as `--agreed`). A story filed during a night: Spec value 4.
General form: one mark on the decision log, one function; a later gate that needs the owner's words can read the same mark.
Wins: no more drafts redone after the first question.
Cost: one short round per story; no agent, no GitHub call.
Changeability: the pass rules live in `firstRound`.
Loop: a refused start or a night row opens it; the recorded decision closes it; the `needs` line shows it open.

## Rollout
- No migration: an old entry has no mark; a story with a critique or agreed fact passes.
- A story with an uncritiqued draft at the update is refused once; record the owner's words.
- Another clone has no facts: record the mark there too.
- An older pinned copy refuses `--first-round` as an unknown flag and checks nothing.

## Contract
- New: `story log <id> --kind decision --first-round`, the refusal lines, the row `needs your answer: questions wait for you`.
- Changed: a `spec-writer` brief names a story; `spec-ready --agreed` can be refused while unattended.
- Kept: `--unattended`, `--still-right`, the other rows.

## Test plan
Journey first-round (`test/story/start-list.test.js`):
  1. Main conversation starts `spec-writer` with no mark → refused with the line, nothing recorded
  2. It records the decision → `spec-writer` and `spec-reviewer` start
  3. Refused: a subagent's `--first-round` → fact-guard's existing line, no entry
  4. Refused: any other `decision` entry → still refused
Journey first-round-night (`test/story/ready-list.test.js`):
  1. A story with no spec and no mark → `needs your answer: questions wait for you`
  2. With the mark → `trickster writes its spec first`
Journey unattended-yes (`test/story/spec-ready-agreed.test.js`):
  1. Night run on, spec committed after the last owner message → `--agreed` refused, file unchanged
  2. A later owner message → `--agreed` writes the line
Rules (unit tests): a `critiqued` fact or a kind without tests passes.
Test files: `test/story/start-list.test.js`, `test/story/ready-list.test.js`, `test/story/spec-ready-agreed.test.js`

## Open questions

| # | Question | Recommendation |
|---|---|---|
| 1 | How is `--agreed` held while nobody is there? | As above, in a night run and in Away; simpler but stricter: always refused then |
| 2 | May the preparation message, sent while you are still there, ask the first round too? | Yes: an answer there unlocks the story; silence leaves it waiting, never a default |
| 3 | A draft typed by the main conversation is caught at the critic, not at the keystroke. Enough? | Yes |

## Status
Done: spec drafted. Not tried: no test or code run.
Next: critic, then the Q&A on the open questions.
Open: the three questions above.
