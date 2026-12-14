<!-- template: spec v4 -->
# Agents band: Details always fits its place, and only agents that work (story #955)

Fix: two things in the agents band that the owner reported on 14-12, after a first fix (#954) that did not cure them.
Goal: the owner, 14-12: "the scrolling inside the pane is jittery"; with a picture of agents that "wait" since 39 hours, counted as at work. "Yes, one line" to: Details uses one line per agent when they don't all fit, and "+N more" turns the page.
Who: everyone who sees the band in an app.

Measured in the desktop app on 14-12: one row of the place is 20 px; the place had 12 to 14 rows and changes with the window; it holds the lines of all plugins together; each step of scrolling draws the whole band again.

## Use cases

- A user wants to read who works without the list moving under the mouse when Details is open → Spec value 1
- A user wants to see every agent when more run than fit → Spec value 2
- A user wants to see only agents that work when some ended long ago → Spec value 3

## User journeys

First and daily:
- 1. six agents run 2. Details opens with one line per agent 3. "+N more" shows the next ones, then the first again 4. "Less" closes → test: agents-band
Failure and recovery:
- 1. the place is lower than expected 2. the first scroll tells the band, and it draws fewer lines → test: band-module
Another person or machine: none, the band is of one session
Leaving and off: none, the setting stays

## Spec values

1. In an app the open band is never taller than its room: `maxRows` times 20 px, less 40 px kept free for another plugin's line (the band can't see whether there is one), less 28 px for its own buttons. When the app reports a tree taller than its window (`ui.scroll`: `contentRows` over `bodyRows`), the band takes off that many rows more, added to what it took off before, as long as `maxRows` stays the same; another `maxRows` starts at nothing again. `maxRows` missing: five rows, as today.
2. Details has two lines per agent (48 px and a gap of 6) while the head (24 px) and all rows fit. When they don't, every row is one line, 26 px and a gap of 4: icon, role, `#<story>`, job (cut), the state's word for failed, stopped, done and waiting, the time at the right end. As many rows stand there as fit under the head; today's limit of five goes. One row always stands there, then without the head, even when the room is lower. What does not fit stands on further pages: `+N more` is a button beside "Less" (24 px high, keyboard, a name for screen readers) that shows the next page, and after the last one the first. "Less" goes back to the first page; a page that no longer exists shows the last one. An agent that comes or goes between two pages may move a row to the other page: accepted, the next turn shows it.
3. Claude Code keeps an agent as `waiting` for ever when it ended its turn and still owns an old background command, and its list can't tell that from a real wait. An agent that waits and sent nothing for 60 minutes (its last request, else its start) is left out: of the band, the head's count and the order. This is worked out at each drawing from the report, never stored: it shows no `done` first, it doesn't count for "usually", and one that works again is there again with its own time. A longer real wait is left out too: accepted, the dashboard shows it. The terminal and the closed band follow the same rule.
4. Unchanged: the closed band, the terminal's drawing, the order, the colours, other plugins' lines.

## Touches

**Files and callers**: `hooks/band/draw.mjs`, `hooks/band/rows.mjs`, `hooks/band/register.tsx`, `hooks/band/draw.d.mts`, `hooks/band/types.d.ts`, `docs/specs/agents-band.md` (values 2 to 4).
**Old tests**: `test/journeys/agents-band.test.js` (Details with seven agents, the low place of #954), `test/unit/agents-band-rules.test.js`, `hooks/band/band.test.tsx`.
**Lanes**: unit, docs, hooks.

## Alternatives and non-goals

- Scrolling that does not jitter: not ours, the app moves the band and asks for a new drawing at each step.
- A side panel for the agents: the owner took it out on 21-11.
- Stopping the old background commands: another thing; the band only shows.

## Design probe

Relies on it: the app reports its place in rows; the size of a row is measured, not documented.
Uncovered: an app with another row size, or two lines of other plugins; the report of `ui.scroll` corrects it after the first scroll.
General form: a thing with a fixed place cuts itself to it, never the place.
Wins: no scrolling in the band, and a true count of agents.
Cost: one state more (the page).
Changeability: the sizes stand in one line of `draw.mjs`.

## Rollout

With the next version, after `/reload-plugins`. Nothing to migrate.

## Contract

None changes.

## Test plan

Journey agents-band (`test/journeys/agents-band.test.js`): two agents: two lines each; seven in 12 rows: one line each, the whole drawing within the place, the pages cover all seven once; a place of 3 rows: one row without the head; 3 agents in 12 rows: one line each; a job with long text stays in its line.
Journey band-module (`hooks/band/band.test.tsx`, run by the same file): `+N more` turns the page and comes round, "Less" goes back to the first; a reported tree taller than its window makes the next drawing lower, a second report lower still, another `maxRows` starts again; an agent that ends between two pages breaks nothing.
Rules (`test/unit/agents-band-rules.test.js`): waiting with a last request 59 minutes old stays, 61 minutes old is gone, not counted, never `done`, and not part of "usually"; a running one of any age stays; without a request the start counts; a new request brings it back.
First real run: the owner opens Details with several agents; passed when nothing in the band scrolls and only working agents stand there.
Test files: `test/journeys/agents-band.test.js`, `test/unit/agents-band-rules.test.js`

## Critique

Scope: the owner's words of 14-12 and "Yes, one line".
Critic: spec-reviewer 14-12 at 19774699d, 5 findings
- a long real wait was dropped → Spec value 3: 60 minutes, the rest accepted
- where the rule lives → Spec value 3: worked out at each drawing
- the correction had no way back → Spec value 1: per `maxRows`
- sizes and a too low place → Spec values 1 and 2
- agents that come and go between pages → Spec value 2: accepted, a test
Owner: agreed 14-12, values 0d89b029, main d46a66fe2

## Status

Draft 14-12.
