<!-- template: spec v4 -->
# Agents band: labels without "waits", scrolling with Details open (story #954)

Fix: two things in the agents band that the owner reported on 14-12.
Goal: the owner, 14-12: "remove this waits and clicking on details makes the scroll bug", "can't scroll", "in the details keep the waits".
Who: everyone who sees the band.

## Use cases

- A user wants to see at a glance who works and for how long when several agents run → Spec value 1
- A user wants to read back in the chat when Details is open → Spec value 3

## User journeys

First and daily:
- 1. an agent waits for its own command 2. its label shows its time as before 3. Details says that it waits → test: agents-band
Failure and recovery: none, the band draws nothing on an error, as today
Another person or machine: none, the band is of one session
Leaving and off: none, the setting stays

## Spec values

1. A label of an agent that waits for its own command shows its time alone, as a running one. Details, the terminal and the text for screen readers still say `waits for its own work`.
2. With Details open "Less" stands under the rows, not beside them, and the picture is given its width and height, so the app knows its place before it loads. The closed band keeps its form.
3. Details shows only the rows its place holds (`maxRows` of the app), one at least, the others as `+N more`: a band taller than its place scrolls itself and takes the wheel from the chat.

## Touches

**Files and callers**: `hooks/band/draw.mjs`, `hooks/band/register.tsx`, `docs/specs/agents-band.md`.
**Old tests**: the state test of `test/journeys/agents-band.test.js`, `hooks/band/band.test.tsx`.
**Lanes**: unit, docs, hooks.

## Alternatives and non-goals

- Shorter rows in Details: not now; they come if the owner's try still shows the problem.

## Design probe

Relies on it: the status line leaves its agent rows out while the band draws; that does not change.
Uncovered: whether the layout is the cause of the scrolling; the owner's try shows it.
General form: a control stands under a tall picture, never beside it.
Wins: shorter labels.
Cost: none.
Changeability: one place draws the band.

## Rollout

With the next version, after `/reload-plugins`. Nothing to migrate.

## Contract

None changes.

## Test plan

Journey agents-band (`test/journeys/agents-band.test.js`): a waiting agent's label has its time, no word and no icon; Details says the words; a low place shows fewer rows; the terminal is as before (its tests stay).
The module's own test (`hooks/band/band.test.tsx`): the place of "Less", the size of the picture.
First real run: the owner opens Details in the app and scrolls; passed when the chat scrolls with the pointer over the chat and over the band's edge. The cause was not reproduced before.
Test files: `test/journeys/agents-band.test.js`

## Critique

Scope: the owner's words of 14-12.
Critic: spec-reviewer 14-12 at 1cc804254, 4 findings
- a band taller than its place takes the wheel → Spec value 3
- the fix is not proven → Status, Test plan
- a waiting and a running label look the same: the owner's wish → Spec value 1
- the claim about the earlier band had no source → dropped
Owner: agreed 14-12, values 91c1d007, main d48cc2957

## Status

Built 14-12; the scrolling is not verified in the app yet.
