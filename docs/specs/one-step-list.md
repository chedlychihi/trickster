<!-- template: spec v4 -->
# One step list, also for moments without a story (#1517)

Feature: One step list, also for moments without a story (#1517)
Goal: The steps of a moment that belongs to no story appear by themselves, so nobody has to remember them.
Concepts: problem single source of truth; design checklist at the point of use; implementation data-driven workflow; code workflow map
What it is: You get the steps of ending a session printed from the one step list as soon as you say "wrap up".
Why: Steps of moments without a story are only text that the main conversation has to remember.
How it works for you: You say "wrap up"; the main conversation gets the steps and works through them.
What changes: A step is written once, carries its setting, and is shown at the moment it is due.
Who: whoever works with trickster, at the end of a session.

Flow:
  1. The user says "wrap up" → the prompt hook adds the list of steps to the main conversation.
  2. The main conversation does them in that order; skill `session-end` says how.

Who can do what: only the user's own message opens a moment through the hook (never an agent's report, `scripts/lib/not-the-user.js`, nor a payload with an `agent_id`); `trickster next session-end` prints the list for anyone in the clone.
Created / changed: nothing is stored; the list is printed and nothing stays open.
Ends / cleanup: nothing to clean up.
Settings: none new; `learn.enabled` and `work.profiles.<profile>.lessonMin` hide their step.
Notifications: none. The user does not see the list, only the work and its end line (answer 29-12).

## Use cases

- The user wants the whole session end done when they say "wrap up" -> Spec value 1
- The user presses "End session", which sends "end the session" (`hooks/band/ask.tsx:55`) -> Spec value 1
- The user types `/session-end` -> Spec value 1
- The user wants no step asked whose setting is off -> Spec value 3
- The main conversation runs the skill without those words (before a `/clear`) -> Spec value 5
- A later story wants its own moment -> Spec value 6

## User journeys

First and daily:
- 1. Say "wrap up" or press "End session". 2. The steps appear. 3. The main conversation does them. → test: wrap-up
Failure and recovery:
- 1. No list in the turn. 2. The skill's top line has `trickster next session-end` run. → test: reprint
Another person or machine: none: same as First and daily above
Leaving and off:
- 1. Learn is off. 2. No learn step is printed. → test: off

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 | the moment in the map, printed by words and by `next` | 4 |
| 2 | the skill becomes details by step id | 2 |

- Part 1: the map entry with printing and hiding; `next` with its usage texts; the hook; the skill's top line and the docs.
- Part 2: the skill's step blocks; the `batch.md` pointer.
- Part 2 is a second PR. It starts only after the list was seen appearing in a real "wrap up" on a clone that runs part 1.
- Until then the double list is settled by one line at the top of the skill: "The printed list wins: its steps and its order; skip a step it does not print. No list in this turn? Run `trickster next session-end`." The line "the night is already off" becomes: off only if this turn's switch line says so, else ask the user to type `night run off`.

## Spec values

1. The proof is the end of a session: when the user says "wrap up", its steps appear from the list by themselves.
2. For every kind of text: a step stands in the one list; a gate is the code that refuses; an always-true rule is one short text. An old text goes only after its step was seen appearing at its moment.
3. A step carries its setting and never shows while that setting is off.
4. The steps, in this order:

| Step id | Printed line | Hidden when |
|---|---|---|
| `settle` | Settle running work: wait up to 10 min for each agent of this session, else checkpoint and stop; leave no process you started. | never |
| `stories` | Clean the stories: stage, next step, open to-dos as steps (skill checkup). | never |
| `next` | Rank what is next; only the user's yes moves the line. | never |
| `playbook` | A correction or wrong brief from this talk: write its playbook line and tell the user. | never |
| `tidy` | Remove merged worktrees and branches (skill project-cleanup). | never |
| `handoff` | Save the hand-off: trickster story handoff session "<text>" | never |
| `learn` | Learn from this session, asking nothing: trickster story learn | `learn.enabled` is `false` |
| `lessons` | Turn repeated refusals into lessons: trickster story lessons | `lessonMin` is `0` |
| `away` | If the user is leaving, not only clearing, and no Away or night run is on: offer the block, then a night run or Away. | never |

5. `trickster next session-end` prints the same list and changes nothing.
6. A later moment is one entry in the list, no code, when the user's words open it.

- No step hides by a done state: a reader costs more than the one line it would save.
- `tidy` has no setting: `cleanup` only says what a merge removes by itself.

## The shape

`MOMENTS` joins `STEPS` in `scripts/story/workflow-map-steps.js`; `workflow-map.js` adds it to `ENTRIES`. Fields reused: `id`, `kind`, `name`, `line`, `skill`, `offs`. New: `opens`, `steps`.

```js
{ id: "session-end", kind: "moment", name: "Wrap up", line: "end of the session", skill: "session-end",
  opens: ["wrap up", "wrap up the session", "wrap up this session", "finish the session", "end the session",
    "end this session", "/session-end", "/trickster:session-end"],
  steps: [
    { id: "handoff", line: 'Save the hand-off: trickster story handoff session "<text>"' },
    { id: "learn", line: "Learn from this session, asking nothing: trickster story learn", offs: [{ key: "learn.enabled", value: false }] },
    // the others of value 4, in that order
  ] },
```

- `offs`: the key and value the story steps already use; in a moment step a match hides the step. A profile key is read through `workflow-mode.js` `profileOf`, so a clone's own value counts.

**Phrase rule**: a phrase of `opens` starts a sentence of the user's message (after "ok", "please", "so", "let's", "can you" at most). It is followed by the message's end, `.` `!` `?` `,`, a new line, "and", "please", "now", "for today", "for now" or "for tonight".

| Message | List |
|---|---|
| "ok, wrap up the session" | yes |
| "when I say wrap up, do less" | no |
| "wrap up, then I'm off" | yes |
| "wrap up the PR text" | no |
| "wrap up and fix the typo" | yes |
| "please end this session now" | yes |
| "end the session and the night run" | yes |
| "did the session end?" | no |

## What is printed

Lines are unnumbered. Hidden steps are not named. With something running and all settings on:

```
Wrap up: end of the session. Do the steps in this order (how: skill session-end).
- Settle running work: wait up to 10 min for each agent of this session, else checkpoint and stop; leave no process you started.
- Clean the stories: stage, next step, open to-dos as steps (skill checkup).
- Rank what is next; only the user's yes moves the line.
- A correction or wrong brief from this talk: write its playbook line and tell the user.
- Remove merged worktrees and branches (skill project-cleanup).
- Save the hand-off: trickster story handoff session "<text>"
- Learn from this session, asking nothing: trickster story learn
- Turn repeated refusals into lessons: trickster story lessons
- If the user is leaving, not only clearing, and no Away or night run is on: offer the block, then a night run or Away.
```

With nothing left running the print is the same: `settle` always shows. With learn off and `lessonMin` 0, those two lines are absent (7 steps). The user sees what the main conversation says and does, as today, ending with "Session saved: /clear, then orchestrate".

## Skill `session-end` (part 2)

It keeps only how to do a step, one block per step id (`handoff: …`), with no numbers, no order of its own, and nothing that orders a step whose setting is off.

| Goes | What the user can still do | Test that keeps it |
|---|---|---|
| The numbers, headings and order | get the steps in the same order | rules test: printed order, `handoff` before `learn`, `away` last |
| `"end the session and the night run" is this skill too: the night is already off.` | type it: the night goes off and the list appears | `menu-section.test.js` (night off), wrap-up (opens) |
| "No process left (servers, test runs, wait loops you started)." | wrap up and have no process left | wrap-up: `settle` says "leave no process you started" |
| "Merged worktrees and branches removed (skill `project-cleanup`)." | have the clean-up done at wrap up | wrap-up: `tidy` line |
| "(after the save, so a failure loses nothing; in Away too, asking nothing)" | keep the hand-off when learn fails | rules test: order; `learn` says "asking nothing" |
| "If the user is leaving (not just clearing)," | clear without being offered Away | rules test: `away` says "not only clearing" |

- Stays: the description's trigger words (they load the skill), every command detail, the time limits, the learn pack handling, the two hand-off lines, the Away choices.

## Adding a later moment

- Opened by the user's words (for example a hotfix): one `MOMENTS` entry.
- Another opener (session start, weekly): also the one call that opens it.

## Not included

- Moving any other steps in: session start, weekly jobs, hotfix, the look step (`ui.lookStep`). Each area's story moves its own and deletes the copies.
- A notice about a cut-off wrap up: no case of harm is known.
- Remembering, ticking off or hiding finished steps.
- An opener other than the user's words.
- "good night" and the other goodbye phrases: they keep their own block (`guided-collab.js` `LEAVING`).
- Other languages than the phrases listed.
- A new command, setting, state file or screen.

## Touches

**Files and callers** (each extends what is there)

| File | Change | Callers | Part |
|---|---|---|---|
| `scripts/story/workflow-map-steps.js`, `workflow-map.js` | `MOMENTS`, added to `ENTRIES` | `workflow-lines.js`, `workflow-map-print.js` (walks `step` only) | 1 |
| `scripts/story/workflow-map-others.js` | the `session-end` no-step row goes | `workflow-map.js` | 1 |
| `scripts/story/workflow-lines.js` | `momentLines`; the local `off` compare (line 16) becomes a shared function: it only prints today, hides nothing | `next.js`, `status.js` | 1 |
| `scripts/story/next.js` | a moment id is answered before the status model is built (line 97); `USAGE` (line 86) and the header | `bin/trickster.js` | 1 |
| `scripts/lib/usage.js` | the `next` help line (39) | `bin/trickster.js` | 1 |
| `scripts/hooks/guided-collab.js` (236 lines, limit 260) | match; one more context part, for `user` only | `hooks/hooks.json` | 1 |
| `test/story/workflow-map.test.js` | the header's contract for `next` (line 17) | none | 1 |
| `hooks/band/ask.tsx` | read only: "End session" sends "end the session", or fills "end the session and the night run" | the band | 1 |
| `skills/session-end/SKILL.md` | the top line (1); details by step id (2) | the skill loader | 1, 2 |
| `skills/orchestrate/batch.md` | line 49 "step 6" becomes step `learn` | the night's end | 2 |
| `docs/features/planning.md` | a short "moments" section | none | 1 |

**Gone or changed**: changed `next [<story>]` (1); gone `skill("session-end")` (1); changed `skills/session-end/SKILL.md` (1, 2)

**Old tests**

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/workflow-map.test.js` | update | kind `moment`; its steps' skills and `offs` keys are checked too | 1 |
| `test/docs/session-checkpoint-skills.test.js` | update | it slices "5. **Hand-off.**" to "6. **Learn**": read the `handoff` block | 2 |
| `test/docs/session-checkpoint-skills.test.js` | keep | its `skill("session-end")` reads the skill's file, not the map row that goes | 1 |
| `test/lib/attended-away-rules.test.js` | update | "Away after Hand-off": the `away` block and the printed order | 2 |
| `test/docs/card-texts.test.js` | keep | their words stay in the step blocks | 2 |
| `test/docs/gaps-23-12-texts.test.js` | keep | their words stay in the step blocks | 2 |

- Stay green unchanged too: `gate-lessons`, `short-messages-texts`, `night-run-rules`, `status-readers`, `story-management-skills`.

**Lanes**: not tried.
**Build items**: 6.
**In flight**: `gh pr list` showed no open PR on these files (29-12).

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| Moments as data in the workflow map, printed by the hook (chosen) | one list, reused `offs`, `next` and the hook |
| The skill runs a command that prints its steps | rejected alone: somebody must remember to load the skill |
| A stop hook that blocks until the steps are done | rejected: a gate, and most steps are judgement |

## Design probe

Uncovered: a wrap up asked in other words -> Spec value 5 (the skill's top line).
General form: one `moment` entry with `opens` and `steps`; hotfix, session start and weekly jobs reuse it.
Wins: the session end stops depending on memory; the simplifying stories get a place to move steps to.
Cost: about ten lines of context per wrap up; the hook reads one small list on each user prompt.
Changeability: a step's words or setting change in one entry.
Loop: none: the list is printed and nothing stays open.

## Rollout

- The hooks run the installed plugin: the list is seen only after part 1 is released or pinned on the clone.
- No config or state change, no migration.

## Contract

| Item | State |
|---|---|
| `trickster next session-end` | new argument; `--json` gives `{ version: 1, moment, lines }` |
| `trickster next <story>` and without a ref | kept |
| Printed lines above | new |
| Config keys | kept, none new |

## Test plan

Real try (29-12, a throwaway prompt hook under `claude -p`): a typed `/trickster:session-end` reaches the hook as those raw words, without a `source`, like a typed "wrap up". Not tried: the "End session" button. Its `source` is unknown, so it is pressed once in the real app after part 1 runs; until then the skill's top line covers it.

Journey wrap-up (`test/story/moments.test.js`):
  1. The user's prompt "wrap up" → the context holds the nine steps in order.
  2. "/session-end" and "/trickster:session-end" → the same list.
  3. Refused: an agent's report holding "wrap up" → no list.
Journey reprint (`test/story/moments.test.js`):
  1. `trickster next session-end` → the same list; no file written.
  2. The list cannot be read → no list, the prompt's other context stays.
Journey off (`test/story/moments.test.js`):
  1. `learn.enabled` false and a clone's `lessonMin` 0 → neither step is printed.
Rules (unit tests): each row of the phrase table and each phrase of `opens`; `handoff` before `learn`, `away` last; each quoted phrase of the skill's description opens the moment.
Test files: `test/story/moments.test.js`, `test/unit/workflow-map.test.js`

## Open questions

None.

## Critique

- 1: the skill stays a second list → Spec value 2
- 2: the remembered moment is overbuilt → Spec value 5
- 3: the marker is wrong with two sessions → declined: the marker is gone
- 4: settle hides while something runs → Spec value 4
- 5: tidy hangs on the wrong setting → Spec value 4
- 6: the phrase rule misses normal words → Spec value 1
- 7: the End session button is not named → Spec value 1
- 8: callers and code claims incomplete → Spec value 5
Owner: agreed 29-12, values 2d414ba3, main 9e82d9962

## Status

- 29-12: fix round after the critic (smaller: nothing remembered, no state readers); no test run, nothing tried. The user agreed it as written.
