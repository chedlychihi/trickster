<!-- template: spec v4 -->
# Gate lessons: a refusal that repeats becomes one proposed fix (story #891)

Feature: refusals that repeat are counted from the records already kept, and join the batch's improvement ideas with one proposed fix each.
Goal: the same refusal stops coming back. Owner, 11-12: lessons live in the playbooks or in the agent traps, never in a separate store; a
  refusal seen twice proposes a line there, on the owner's yes.
Who: the main conversation (lists, proposes); the owner (picks); agents (read the traps and playbooks they already read).
Flow:
  1. A gate refuses and saves its cause record, as today.
  2. Before Batch done, while it gathers the up to 3 improvements, the main conversation runs `trickster story lessons`.
  3. A repeated refusal is one improvement idea, its fix chosen by value 4; the owner picks in the same question as the others.
Who can do what: anyone lists; the owner picks every line and change.
Created / changed: one command, one knob, one sentence in the Improvements step.
Ends / cleanup: the records expire with `state.retentionDays`, as today.
Settings: `work.profiles.<name>.lessonMin` (value 5).
Notifications: none of its own; the batch's one improvements question.
Reuse: the cause records and `causeTrust` (`scripts/lib/causes.js`), the batch's start (`scripts/story/learn.js:sessionStart`), the Improvements step
  (`skills/orchestrate/batch.md`), `trickster traps add`, the lesson-home rule (`rules/playbook-loop.md`).
Not included: a lesson store and a "Known gate failures" block in the briefs (the 11-12 draft, dropped by the owner); red tests and lanes;
  anything written without the owner's yes; the fixes of today's three top refusals, which are the first real run.
Open questions: none.

## Use cases

- The owner wants the same refusal to stop when agents keep hitting it → Spec value 4
- The owner wants the real repeats, not single events, when a batch ends → Spec value 2
- The owner wants a better check, not more text, when agents hit a trap they were already told about → Spec value 4
- The owner wants one question, not two, when a batch ends → Spec value 6
- The owner wants to see whether the last fix worked when they ask for an older period → Spec value 1
- A teammate wants the lesson on their clone too when it was learned on another one → Spec value 4

## User journeys

First and daily:
- 1. a batch ends 2. three refusals repeated 3. the improvements question holds them 4. a pick lands in its home → test: lessons-batch-done
Failure and recovery:
- 1. a record is cut off or unreadable 2. it is skipped 3. the list still shows → test: lessons-bad-records
Another person or machine: none: records are local, the lesson itself travels in the repository
Leaving and off:
- 1. `lessonMin` is 0 2. the command says it is off 3. the improvements go on without it → test: lessons-off

## Spec values

1. `trickster story lessons [--since <date>]` reads the cause records in this clone's trust folder (`causeTrust(root)`), by default from the batch's start
   (`sessionStart`). It writes nothing. Its first line: `Refusals since <dd-mm HH:MM>: <n>, at least` (a storm over 500 an hour is not fully kept), in
   local time, `<n>` without the lane records of value 2.
2. Two refusals are the same when gate (`command`) and reason are equal after this: a sha (7 or more hex characters with a digit), `#<n>`, a date or
   time, quoted text (single, double or backtick) and a path become one mark each, then everything after the first `;` is dropped. Quoted text right after
   `agent trap ` stays. Records with a `lanes` field are left out. A group shows from `lessonMin` refusals.
3. One line per group, most frequent first, at most 10: `<n>x <gate>: <reason, at most 160 characters>`, then ` [told: trap <name>]` when the reason holds
   `agent trap` and a name. The reason shown is the newest record's own text, not the one with marks. No group: `No refusal repeated`.
4. The proposal for a group, the first that fits:
   a. `[told: trap …]`: agents already read it. A fix story for the check: the refusal prints the exact command to run instead, or the check does
      the right thing by itself. No more text for agents;
   b. a script can detect it: one trap line (`trickster traps add`);
   c. else one line in the team playbook, or in the owner playbook for the owner's own workflow. When a line there already says it: (a).
5. `lessonMin`, per work profile, optional: 0 (off) or 2 to 20, default 2.
6. The Improvements step of `skills/orchestrate/batch.md` runs the command and counts its groups in the same 3 places, the most frequent first among them,
   each with its count as evidence. Unattended, they go to the return report with the other ideas.

## Touches

**Files and callers**: new `scripts/story/lessons.js`; `scripts/lib/causes.js` (a reader of the records); `scripts/story/cli.js` (259 lines: one line beside
  `learn`, its help line joined to another); `scripts/lib/config-work.js`; `skills/orchestrate/batch.md`; `rules/playbook-loop.md` (one line: value 4a);
  `docs/specs/work-profiles.md` (the knob).
**Old tests**: `test/gate-lessons.test.js` of this branch tests the dropped store: rewritten. The branch's lane entry for it stays.
**Lanes**: unit, docs.
**Build items**: 3.
**In flight**: #904 changes other files; none of these.

## Alternatives and non-goals

A store of its own: the cause records already hold every refusal. A "closed round" mark and "again" counts: new state for what `--since` answers. The weekly
retro: it reads problem entries, and the shell gates write none. The list in each brief: agents already read the traps and still hit them.

## Design probe

Uncovered: a refusal that saves no cause record is not counted
General form: any later gate that saves a cause is counted without a change here
Wins: 85 of the 181 refusals from 11-12 22:00Z to 12-12 14:20Z were three mistakes; each cost an agent one turn.
Cost: one file, one command, no hook, no time in any gate.
Changeability: the grouping is one function; a new mark is one pattern in it.

## Rollout

An optional knob, no migration. Old records are read as they are. First real run: this repository's own records. They must show the waiting command (42, a
known trap), a guarded command through a runner (27, in no rule) and the multi-line `node -e` (16, a known trap).

## Contract

New: `trickster story lessons [--since <date>]` and the knob `lessonMin`.

## Test plan

Journey lessons-batch-done
  Records of one refusal with other numbers, shas, quotes and paths form one group with the right count; `PR #1: #2's approval is at <sha>` groups; the same
  refusal with a second part after `;` joins it; two refusals that both start with `Blocked:` stay two; a single one and a record with `lanes` are not
  shown; a trap's name shows; `--since` moves the start; the default is the batch's start. The Improvements text names the command and the same 3.
Journey lessons-bad-records
  A cut-off file, a link and a missing folder: skipped, exit 0.
Journey lessons-off
  `lessonMin` 0: the command says it is off. 1 and 21 are refused naming the knob; default 2.

## Critique

Critic: spec-reviewer 12-12 at 8b6ac87f, 8 findings
- the top three were misread: one is no known trap → Spec value 4
- "change the gate" does not say how; a script can only tell a trap by its name → Spec value 4
- a second question beside the improvements question → owner: in that same list
- the closed-round state is not needed → Spec value 1
- two knobs, and a default of 3 against "seen twice" → Spec value 5
- wrong folder for the records → Spec value 1
- lane records are told by their field; counts are a floor → Spec value 2
- grouping too loose to build; its cut at the first `:` is declined, it would merge every `Blocked:` line → Spec value 2
Owner: agreed 12-12

## Status
agreed 12-12. Next: the test-writer, when a slot is free.
