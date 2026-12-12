<!-- template: spec v4 -->
# Gate lessons: a refusal that repeats becomes one proposed fix (story #891)

Feature: refusals that repeat are counted from the records already kept, and the owner is offered one fix for each at Batch done.
Goal: the same refusal stops coming back. Owner, 11-12: lessons live in the playbooks or in the agent traps, never in a separate store; a
  refusal seen twice proposes a line there, on the owner's yes.
Who: the main conversation (lists, proposes); the owner (picks); agents (read the traps and playbooks they already read).
Flow:
  1. A gate refuses and saves its cause record, as today.
  2. At Batch done the main conversation runs `trickster story lessons`: the refusals that repeated since the last round, most frequent first.
  3. For each it proposes one fix by value 4, at most 3 in one question; the owner picks.
  4. The fix lands in its home; `trickster story lessons --close` starts the next count.
Who can do what: anyone lists; only the main conversation closes a round; the owner picks every line and change.
Created / changed: one command, one time stamp, one step in the Batch done text.
Ends / cleanup: the records expire with `state.retentionDays`, as today.
Settings: `work.profiles.<name>.lessonMin` and `lessonMax` (value 5).
Notifications: the one question at Batch done; nothing when no refusal repeated.
Reuse: the cause records (`scripts/lib/causes.js`), `trickster traps add`, the lesson-home rule (`rules/playbook-loop.md`), the Batch done step.
Not included: a lesson store and a "Known gate failures" block in the briefs (the 11-12 draft, dropped by the owner); red tests and lanes; writing
  a line without the owner's yes; the late end check of builders (#904).
Open questions: none.

## Use cases

- The owner wants the same refusal to stop when agents keep hitting it → Spec value 4
- The owner wants the real repeats, not single events, when a batch ends → Spec value 2
- The owner wants a stronger fix when agents hit a trap they were already told about → Spec value 4
- The owner wants no question when nothing repeated → Spec value 3
- The owner wants to see whether the last fix worked when the next batch ends → Spec value 6
- A teammate wants the lesson on their clone too when it was learned on another one → Spec value 4

## User journeys

First and daily:
- 1. a batch ends 2. three refusals repeated 3. one question 4. the picks land in their homes → test: lessons-batch-done
Failure and recovery:
- 1. a record is cut off or unreadable 2. it is skipped 3. the list still shows → test: lessons-bad-records
Another person or machine: none: records are local, the lesson itself travels in the repository
Leaving and off:
- 1. `lessonMax` is 0 2. Batch done asks nothing → test: lessons-off

## Spec values

1. `trickster story lessons [--since <date>]` reads the cause records of this clone, from the last closed round, else the last 7 days. It writes
   nothing.
2. Two refusals are the same when gate (`command`) and reason are equal after story and PR numbers, shas, dates, quoted text and paths are
   replaced by a mark. Records of red lanes and tests (`check: lane …`) are left out. A group shows from `lessonMin` refusals.
3. One line per group, most frequent first: `<n>x <gate>: <reason, at most 160 characters>`, then ` [trap: <name>]` when the reason names an agent trap.
   Nothing repeated: `No refusal repeated since <date>`.
4. The proposal per group, in this order:
   a. it names a trap, or a playbook or CLAUDE.md line already says it: agents were told and still do it, so another line is not offered. The offer is to
      change the gate or its message, so that the refusal names the right next step, or the prompt that leads agents there;
   b. a script can detect it and nothing tells agents yet: one trap line (`trickster traps add`);
   c. else one team playbook line (the owner playbook when it is the owner's own workflow).
   Change (a) is a fix story with its own spec; (b) and (c) are one line in the batch's docs PR.
5. `lessonMin` (2-20, default 3) and `lessonMax` (0-5, default 3, the proposals per round), per work profile, optional. 0 turns the step off.
6. `trickster story lessons --close` stores the time of the round in `<state>/lessons.json` `{ closedAt, shown: [{ key, count }] }`. A group that was
   shown in the last round and repeats again carries ` (again: <n> last time)`.
7. `skills/orchestrate/batch.md`, Batch done, gets one step: run it, ask once, close. Unattended, it is listed in the return report and not closed.

## Touches

**Files and callers**: new `scripts/story/lessons.js`; `scripts/lib/causes.js` (a reader of the records); `scripts/story/cli.js` (259 lines: the command
  joins a command module); `scripts/lib/config-work.js`; `skills/orchestrate/batch.md`; `rules/playbook-loop.md` (one line: the repeat rule of value 4a).
**Old tests**: `test/gate-lessons.test.js` of this branch tests the dropped store: replaced.
**Lanes**: unit, docs.
**Build items**: 3.
**In flight**: #904 writes better refusals, it does not touch these files.

## Alternatives and non-goals

Counting in a store of its own: the cause records already hold every refusal. Showing the list in each brief: agents already read the traps, and the top three
refusals are traps they read. Asking after every second refusal: a question in the middle of the work; Batch done is when fixes are planned.

## Design probe

Uncovered: a refusal that saves no cause record is not counted
General form: any later gate that saves a cause is counted without a change here
Wins: 84 of the 192 refusals from 11-12 22:00Z to 12-12 14:20Z were three known traps; each cost an agent one turn.
Cost: one file, one command, no hook, no time in any gate.
Changeability: the grouping is one function; a new mark is one pattern in it.

## Rollout

Optional knobs, no migration. Old records are read as they are.

## Contract

New: `trickster story lessons [--since <date>] [--close]`, `<state>/lessons.json`, the knobs `lessonMin` and `lessonMax`.

## Test plan

Journey lessons-batch-done
  Records of one refusal with other numbers, shas and paths form one group with the right count; a single one and a red lane are not shown; a trap's name
  shows; `--close` then starts at zero; the same refusal again shows `(again: <n> last time)`.
Journey lessons-bad-records
  A cut-off file, a link and an empty folder: skipped, exit 0.
Journey lessons-off
  `lessonMax` 0: the command says it is off; a value out of range is refused naming the knob.
Rules: the Batch done text holds the step; `--close` from an agent is refused; no secret text is printed.

## Status
12-12: re-specced after the owner's note of 11-12; waiting for its critic.
