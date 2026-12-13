<!-- template: spec v4 -->
# One map of the workflow that the orchestrator follows and doctor checks (story #874)

Feature: the workflow's parts and how they connect stand in one data file. From it, `trickster next #id` says for any story what comes next, who does it, with which command, what the owner has to do and which setting changes that.
  A test keeps the map and trickster's real parts in step.
Targets: docs/specs/pictures/workflow-map-1.png@2f32732 (owner confirmed); on 13-12, only the text of the panel's Next line changes
Goal: the owner, 10-12: the orchestrator has no skeleton of its own workflow and looks a skill up only when it is named, so new users never learn what exists; parts exist but are not wired together. Seen 13-12: skill `where` still
  says "the dashboard comes in phase 6"; the contract at session start names 8 steps with no settings; the rest is spread over seven files of skill `orchestrate` (40 KB). `behindOk` and the merge train exist, and no text says
  which setting turns them on.
Who: the main conversation (asks for the next step), a new user (reads what exists), the owner (sees what waits on them and why).
Flow:
  1. A story moves, an agent ends or a session starts. The main conversation reads the new line after that story in status, or runs `trickster next #id`.
Who can do what: the map ships with trickster and is read only; a project's own stages, skills and overrides join it from its config.
Created / changed: nothing is saved in a project.
Ends / cleanup: none to clean.
Settings: none of its own.
Notifications: none.
Reuse: `scripts/story/status-state.js` (the 19 state words: parked, fix round, waiting merge, …), which become the map's keys; `scripts/story/needs-you.js` (what waits on the owner), `scripts/story/route.js` (risky, tiny, normal), the settings lists and
  defaults in `scripts/lib/config-*.js`; the "Next:" line of `scripts/dashboard/panel-head.js`, which then reads the map too. New: the table itself; none fits (searched `workflow`, `nextStep`, `walkthrough`, `Next:` under `scripts`).
Not included: the dashboard page that draws the workflow (the owner, 12-12: later, on the base of #911, with drawn options per part); changing the workflow itself; rewriting skill `orchestrate` (#906 and #661); printing the skills
  `where` and `skills` from the map (they hold more than it); a tour for new users.
Open questions: none.

## Use cases

- The main conversation wants the next step of a story when an agent has ended → Spec value 2
- The owner wants to know what is expected of them when a story waits → Spec value 2
- A new user wants to know what exists when their story reaches it → Spec value 4
- The owner wants to see which setting turns a part on when it does nothing → Spec value 3
- A project with its own stage wants it in the answer when a story is there → Spec value 6
- A developer of trickster wants to be stopped when they add a skill and forget the map → Spec value 5
- A user wants a drawing of the whole workflow when they learn it → follow-up #911

## User journeys

First and daily:
- 1. the test-writer ends 2. status says `next: build, by the builder or Codex` with the command 3. the builder starts → test: workflow-map
- 1. a PR is approved and green, a second one too 2. the line names merging while Away and that it is off, with its setting → test: workflow-map
Failure and recovery:
- 1. a story has a state the map does not know 2. the line says so and names `trickster story show` → test: workflow-map
Another person or machine:
- 1. a clone with another profile asks 2. the answer shows that clone's value and the key it comes from → test: workflow-map
Leaving and off:
- 1. a project overrides rule `workflow` 2. its text is used, `trickster next` still answers → test: workflow-map

## Spec values

1. The map is one file, `scripts/story/workflow-map.js`: plain data, no logic. Five kinds of entry, each with an id, a name and one line of plain words: step, mode, profile, merge route, proof. A step's id is the state word of
   `status-state.js`; it names who acts, the skill or command, what the owner does, what comes after, and its settings by config key, most important first.
2. `trickster next [#id]` (no id: every story in flight, one line each) prints at most 6 lines: where it is, what comes next, who, the exact command, what is yours (`Yours: look at the picture and say OK`, or `Yours: nothing`), and
   value 3's line. `--json` too. It reads what is recorded: the state word, the route, open questions, holds, the PR. What no record holds is not guessed: `the builder or Codex (trickster codex kind <id> says which)`. It
   starts nothing. The one-line form is a new line after each story in flight in `trickster story status`, which a session start prints too, and the story panel's "Next:" says the same.
3. Settings in place: the first two settings of that step that are not at their default, or that keep a named part off (`merging while Away: off here, work.awayMerge is none`), with the value the code reads and where it is changed.
4. A part this clone has never used says so: `not yet used here: <its one line>`. It is worked out from the facts, nothing is remembered: the line stays until the part was used once, then it is gone for good.
5. It cannot drift: one test compares both ways. From the code to the map: every state word, work profile, mode, merge route, shipped skill and agent has an entry, or one that says `part: false` with its reason (`windows-shell`: a helper).
   From the map to the code: every command, skill, agent and setting it names exists. `trickster doctor` does the same for a project's own stages, skills and agents, one line each.
6. A project's extension stage, its own skills and agents appear with the line the config gives them; without one, their name and file.
7. Rule `workflow`, the list every session starts with, equals what the map prints; `node scripts/story/workflow-map-print.js --write` writes it and a test compares. A project's override wins as before. Skills `where` and `skills` stay
   written by hand; the test checks that they name every stage, mode and typed skill of the map. The stale line "the dashboard comes in phase 6" goes.
8. Skill `orchestrate` points to `trickster next` in two places: after every agent's end, and when the owner asks "what now". No step list is copied there.

## Touches

**Files and callers**: new `scripts/story/workflow-map.js`, `scripts/story/workflow-map-print.js`, `scripts/story/next.js`; `bin/trickster.js` (the command and its help line; `scripts/story/cli.js` is at its size limit), `scripts/story/status-print.js` (the line; the
  session start prints the same text), `scripts/dashboard/panel-head.js` (its "Next:"), `scripts/checks/doctor.js`.
  Texts: `rules/workflow.md`, `skills/where/SKILL.md`, `skills/orchestrate/SKILL.md`, `skills/orchestrate/notice.md`.
**Old tests**: those of the status text, the story panel's head, the session-start text and the rule `workflow`.
**Lanes**: story, dashboard, unit, docs; both new test files go into their lane's command and files.
**Build items**: 5, one part.
**In flight**: after #713 and #877 (both change status and skill `orchestrate`); before or with #906 (docs and rules).

## Alternatives and non-goals

A longer rule text: it was one, and it went stale. Deriving the steps from the code: the code knows gates, not who does what or what to tell the owner. A drawing first: it would be a second place to keep right. A state machine that
drives the stories: the facts already do that; the map explains, it decides nothing.

## Design probe

Uncovered: the drawing → follow-up #911
General form: one entry per part; the command, the texts and later the page read the same entries
Wins: no step forgotten between two agents; a new user meets each part when it matters
Cost: one line per story in flight in every status; one more file to fill in when a part is added
Changeability: a new part is one entry, and a test asks for it

## Rollout

One PR. No config step.

## Contract

New: `trickster next`, one line per story in flight in status. Changed: rule `workflow` is printed from the map, the panel's "Next:" reads it. Kept: stages, facts, gates, rule names, overrides.

## Test plan

Journey workflow-map (`test/journeys/workflow-map.test.js`):
  1. One story taken through its facts, from To do to Done, on the tiny, normal, risky and screen route → the right next step, doer and command at each; "Yours" only where the owner acts; status, command and panel say the same
  2. A held story, one with an open question, one in its second fix round, a ref with the clone's letter (`a-7`) → each its line
  3. Two PRs ready with the train off → the setting named with its value; never more than 2 settings
  4. A part never used → `not yet used here`; after its first fact → gone
  5. An extension stage, an overridden rule, a state without an entry → each its line
Rules (unit tests): map and code agree both ways; rule `workflow` equals the printed text; the two skills name every stage, mode and typed skill.
First real run: `trickster next` on every story in flight here, compared with what the session would have done; each difference is settled in the map.
Test files: `test/journeys/workflow-map.test.js`, `test/unit/workflow-map.test.js`

## Critique

Scope round 12-12: first the one data file the orchestrator follows, checked against the real settings; the dashboard page comes later, on the new base of #911.
Critic: spec-reviewer 13-12 at 1e34eb54, 10 findings
- some answers rest on facts nobody records → Spec value 2, named and not guessed
- `status-state.js`, `needs-you.js` and the panel's "Next:" already know half → Reuse, Spec value 1
- status has no such line today → Flow, Spec value 2
- "new here, once" needs a memory, and nothing is saved → Spec value 4
- both ways for every command makes a long list of exceptions → Spec value 5
- two of the three texts hold more than the map → Spec value 7
- who writes the printed text was open → Spec value 7
- another clone's values cannot be read from here → User journeys
- which two settings was open → Spec value 3
- missing callers, size limit, lanes → Touches
Owner: agreed 13-12, values 794ae59c, main 11695b483
Checked: 13-12 at main f30d08263, main's changes since 13-12 add the skill triage and words in status and orchestrate; the state words the map stands on are the same

## Status

agreed 13-12 by the owner, all values as written. Built 13-12 (story #874), not yet merged.
