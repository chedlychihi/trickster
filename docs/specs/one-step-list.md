<!-- template: spec v4 -->
Feature: One step list, also for moments without a story (#1517)
Goal: The steps of a moment that belongs to no story appear by themselves, so nobody has to remember them.
Concepts: problem single source of truth; design checklist at the point of use; implementation data-driven workflow; code workflow map
What it is: You get the steps of ending a session printed from the one step list as soon as you say "wrap up".
Why: Steps of moments without a story are only text that the main conversation has to remember.
How it works for you: You say "wrap up"; the main conversation gets the steps that are due and works through them.
What changes: A step is written once, carries its setting, and an unfinished wrap up is named at the next session start.
Who: whoever works with trickster, at the end of a session.

Flow:
  1. The user says "wrap up" → the prompt hook adds the list of due steps to the main conversation.
  2. The main conversation does them in order; skill `session-end` says how.
  3. The hand-off is saved → the moment is closed.
  4. The session ends before that → the next session start names it.

Who can do what: only the user's own message opens a moment by words (an agent's report never does, `scripts/lib/not-the-user.js`); `trickster next session-end` prints it for anyone in the clone.
Created / changed: `<state>/moments.json`, `{ "session-end": "<time opened>" }`, written when the moment opens.
Ends / cleanup: the entry goes at the first session start after it, finished or not (a start after a compact keeps an unfinished one).
Settings: none new; steps hide by `learn.enabled`, `work.profiles.<profile>.cleanup` and `work.profiles.<profile>.lessonMin`.
Notifications: one line at the next session start, only when the hand-off was not saved.

## Use cases

- The user wants the whole session end done when they say "wrap up" -> Spec value 1
- The user wants no step asked whose setting is off -> Spec value 3
- The user wants to hear about a wrap up that was cut off -> Spec value 5
- The main conversation ran the skill without the words (before a `/clear`) -> Spec value 6
- A later story wants its own moment -> Spec value 7

## User journeys

First and daily:
- 1. Say "wrap up". 2. Due steps appear. 3. Hand-off saved. → test: wrap-up
Failure and recovery:
- 1. `/clear` before the hand-off. 2. The next start names the unfinished wrap up. → test: cut-off
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. Learn is off. 2. No learn step is printed. → test: off

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 | the moment in the map: print, open, close, notice | 5 |
| 2 | after one seen wrap up: the skill lines the list says go | 2 |

- Part 2 is a second PR: it starts only after the list was seen appearing in a real "wrap up" on a clone that runs part 1.

## Spec values

1. The proof is the end of a session: when the user says "wrap up", its steps appear from the list by themselves.
2. For every kind of text: a step stands in the one list; a gate is the code that refuses; an always-true rule is one short text. An old text goes only after its step was seen appearing at its moment.
3. A step carries its setting and never shows while that setting is off.
4. A step hides by itself only where its done state is already readable:

| Step id | Printed line | Hidden when |
|---|---|---|
| `settle` | Settle running work: <what runs>. Wait up to 10 min, else checkpoint and stop; leave no process. | no agent and no background command of this session is listed (`agent-pulse.js`) |
| `stories` | Clean the stories: stage, next step, open to-dos as steps (skill checkup). | never |
| `next` | Rank what is next; only the user's yes moves the line. | never |
| `playbook` | A correction or wrong brief from this talk: write its playbook line and tell the user. | never |
| `tidy` | Remove merged worktrees and branches (skill project-cleanup). | `cleanup` is `off` |
| `handoff` | Save the hand-off: trickster story handoff session "<text>" | a hand-off was saved since the moment opened (`handoffs.js` `readSession`) |
| `learn` | Learn from this session, asking nothing: trickster story learn | `learn.enabled` is `false` |
| `lessons` | Turn repeated refusals into lessons: trickster story lessons | `lessonMin` is `0` |
| `away` | If the user is leaving, not only clearing: offer the block, then a night run or Away. | Away or a night run is on |

5. The moment is opened by the words, closed by its `closes` step (`handoff`), and an unfinished one is named once at the next session start.
6. `trickster next session-end` prints the same list and opens the moment if it is not open.
7. A later moment is one entry in the list, no code, when the user's words open it.

## The shape

`MOMENTS` joins `STEPS` in `scripts/story/workflow-map-steps.js`; `workflow-map.js` adds it to `ENTRIES`. Fields reused: `id`, `kind`, `name`, `line`, `skill`, `command`, `offs`. New: `opens`, `closes`, `steps`, `done`.

```js
{ id: "session-end", kind: "moment", name: "Wrap up", line: "end of the session", skill: "session-end",
  opens: ["wrap up", "finish the session", "end the session", "/session-end", "/trickster:session-end"], closes: "handoff",
  steps: [
    { id: "settle", line: "Settle running work: {found}. Wait up to 10 min, else checkpoint and stop; leave no process.", done: "nothing-running" },
    { id: "tidy", line: "Remove merged worktrees and branches (skill project-cleanup).", offs: [{ key: `${P}.cleanup`, value: "off" }] },
    { id: "handoff", line: 'Save the hand-off: trickster story handoff session "<text>"', done: "handoff-saved" },
    // the others of value 4, in that order
  ] },
```

| Field | Rule |
|---|---|
| `opens` | The phrase opens a sentence of the user's message (after "ok", "please", "so", "let's", "can you" at most) and ends it, or goes on with "and", "please", "for today", "for now", "for tonight". "wrap up the PR text" opens nothing. |
| `offs` | The key and value that the story steps already use; in a moment step the whole step is hidden. A profile key is read as the work reads it (`workflow-mode.js` `profileOf`), so a clone's own value counts. |
| `done` | The name of a state reader. Three exist: `nothing-running`, `handoff-saved`, `unattended`. A reader that cannot read shows the step. |
| `{found}` | What the reader found, one line. |
| `closes` | The step id that ends the moment. A moment without it is printed and never remembered. |

## What is printed

Hidden steps are not named. Lines are unnumbered, so the skill's own numbers never disagree.

Something running (all settings on, no night):

```
Wrap up: end of the session. Do the steps in this order (how: skill session-end).
- Settle running work: builder #1503, npm test 4 min. Wait up to 10 min, else checkpoint and stop; leave no process.
- Clean the stories: stage, next step, open to-dos as steps (skill checkup).
- Rank what is next; only the user's yes moves the line.
- A correction or wrong brief from this talk: write its playbook line and tell the user.
- Remove merged worktrees and branches (skill project-cleanup).
- Save the hand-off: trickster story handoff session "<text>"
- Learn from this session, asking nothing: trickster story learn
- Turn repeated refusals into lessons: trickster story lessons
- If the user is leaving, not only clearing: offer the block, then a night run or Away.
```

Nothing left running, learn off:

```
Wrap up: end of the session. Do the steps in this order (how: skill session-end).
- Clean the stories: stage, next step, open to-dos as steps (skill checkup).
- Rank what is next; only the user's yes moves the line.
- A correction or wrong brief from this talk: write its playbook line and tell the user.
- Remove merged worktrees and branches (skill project-cleanup).
- Save the hand-off: trickster story handoff session "<text>"
- Turn repeated refusals into lessons: trickster story lessons
- If the user is leaving, not only clearing: offer the block, then a night run or Away.
```

Next session start, only when the hand-off was not saved:

```
Not finished: wrap up of 29-12 18:05, no hand-off saved: trickster next session-end
```

The user sees what the main conversation says and does, as today, ending with "Session saved: /clear, then orchestrate".

## Skill `session-end` (part 2)

| Goes | What the user can still do | Test that keeps it |
|---|---|---|
| `"end the session and the night run" is this skill too: the night is already off.` | type it: the night goes off and the list appears | `menu-section.test.js` (night off), Journey wrap-up (opens) |
| Step 1: "No process left (servers, test runs, wait loops you started)." | wrap up with nothing left running | Journey wrap-up: the `settle` line says "leave no process" |
| Step 4: "Merged worktrees and branches removed (skill `project-cleanup`)." | have the clean-up done at wrap up | Journey wrap-up (line shown), Journey off (hidden at `cleanup` off) |
| Step 6: "after the save, so a failure loses nothing;" | keep the hand-off when learn fails | rules test: `handoff` stands before `learn` |
| Step 7: "If the user is leaving (not just clearing)," | clear without being offered Away | rules test: the `away` line says "not only clearing" |

- Stays: the description's trigger words (they load the skill), every command detail, the time limits, the learn pack handling, the two hand-off lines, the choices of step 7, the step headings and numbers.
- Added in part 1, one line at the top: "Steps not printed in this turn? Run `trickster next session-end`."

## Adding a later moment

- Opened by the user's words (for example a hotfix): one `MOMENTS` entry.
- A step that hides by a new state: also one reader. Another opener (session start, weekly): also the one call that opens it.

## Touches

**Files and callers** (each extends what is there)

| File | Change | Callers |
|---|---|---|
| `scripts/story/workflow-map-steps.js`, `workflow-map.js` | `MOMENTS`, added to `ENTRIES` | `workflow-lines.js`, `workflow-map-print.js` (walks `step` only) |
| `scripts/story/workflow-map-others.js` | the `session-end` no-step row goes | `workflow-map.js` |
| `scripts/story/workflow-lines.js` | `momentLines` beside `linesFor`, same `offs` compare | `next.js`, `status.js` |
| `scripts/story/next.js` | `main` takes a moment id; readers (`agent-pulse.js` `listed`, `rowsOf`); the marker | `bin/trickster.js`, both hooks |
| `scripts/hooks/guided-collab.js` (236 lines, limit 260) | match; one more context part, for `user` only | `hooks/hooks.json` |
| `scripts/hooks/welcome.js` | the notice, also in a clone where no story moved | `hooks/hooks.json` |
| `skills/session-end/SKILL.md` | one line added (part 1), lines gone (part 2) | the skill loader |
| `docs/features/planning.md` | a short "moments" section | none |

**Gone or changed**: `changed \`trickster next\`` (1), `gone \`skill("session-end")\` row` (1), `changed \`skills/session-end/SKILL.md\`` (1, 2)

**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/workflow-map.test.js` | update | kind `moment`; its steps' skills, commands and `offs` keys are checked too | 1 |

- Skill tests that must stay green unchanged: `gate-lessons`, `short-messages-texts`, `attended-away-rules`, `night-run-rules`, `status-readers`, `story-management-skills`, `session-checkpoint-skills`, `card-texts`, `gaps-23-12-texts`.

**Lanes**: not tried.
**Build items**: 7.
**In flight**: `gh pr list` showed no open PR on these files (29-12).

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| Moments as data in the workflow map, printed by the hook (chosen) | one list, reused `offs`, `next` and hooks |
| The skill runs a command that prints its steps | rejected: somebody still has to remember to load the skill |
| A stop hook that blocks until the steps are done | rejected: a gate, and most steps are judgement |

## Design probe

Uncovered: a wrap up asked in other words -> Spec value 6 (the skill's line).
General form: one `moment` entry with `opens`, `steps`, `closes`; hotfix, session start and weekly jobs reuse it.
Wins: the session end stops depending on memory; the simplifying stories get a place to move steps to.
Cost: about nine lines of context per wrap up; the hooks read one small list, only on a match or a session start.
Changeability: a step's words or setting change in one entry.
Loop: opened by the words; closed by the saved hand-off; the next session start notices.

## Rollout

- The hooks run the installed plugin: the list is seen only after part 1 is released or pinned on the clone.
- A pinned older copy ignores `moments.json`; no config or state migration.

## Contract

| Item | State |
|---|---|
| `trickster next <moment>` | new argument; `--json` gives `{ version: 1, moment, lines }` |
| `trickster next <story>` and without a ref | kept |
| Printed lines above | new |
| `<state>/moments.json` | new |
| Config keys | kept, none new |

## Test plan

Journey wrap-up (`test/story/moments.test.js`):
  1. The user's prompt "wrap up" with a builder listed → the context holds the list, `settle` names the builder, `moments.json` holds the time.
  2. Refused: an agent's report holding "wrap up" → no list, no marker.
  3. Refused: "wrap up the PR text" → no list.
  4. `trickster next session-end` after the hand-off → no `handoff` line.
Journey cut-off (`test/story/moments.test.js`):
  1. Open, save nothing, session start → the "Not finished" line once; the second start says nothing.
  2. Open, save the hand-off, session start → no line, marker gone.
  3. A start after a compact → the line, marker kept.
Journey off (`test/story/moments.test.js`):
  1. `learn.enabled` false, a clone's `cleanup` off, `lessonMin` 0, a night on → none of those four steps is printed.
Rules (unit tests): phrase matching (each phrase, a sentence start, "end the session and the night run"); a reader that cannot read shows its step; another session's agent is not named; `handoff` before `learn`; each quoted phrase of the skill's description opens the moment.
Test files: `test/story/moments.test.js`, `test/unit/workflow-map.test.js`

## Open questions

1. What counts as a finished wrap up? Recommended: the saved hand-off. Example: the hand-off is saved and you `/clear` during learn, then the next session says nothing; learn has its own due line.
2. Do you want to see the list yourself? Recommended: no, only the main conversation gets it. Example: you type "wrap up" and see Claude work and then "Session saved", not nine lines first.
3. Which words open it? Recommended: "wrap up", "finish the session", "end the session". Example: "good night" offers the block as today and does not start the wrap up.

## Status

- 29-12: drafted from the story's answers; no test run, nothing tried. Next: critic, then the Q&A.
