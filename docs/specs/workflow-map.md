<!-- template: spec v4 -->
# One map of the workflow that the orchestrator follows and doctor checks (story #874)

Feature: the workflow's parts and how they connect stand in one data file. From it, `trickster next #id` says for any story what comes next, who does it, with which command, what the owner has to do and which setting changes that.
  Three texts that repeat the workflow today are printed from it.
Goal: the owner, 10-12: the orchestrator has no skeleton of its own workflow and looks a skill up only when it is named, so new users never learn what exists; parts exist but are not wired together. Seen 13-12: skill `where` still
  says "the dashboard comes in phase 6"; the contract at session start names 8 steps with no settings; the rest is spread over seven files of skill `orchestrate` (40 KB). `behindOk` and the merge train exist, and no text says
  which setting turns them on.
Who: the main conversation (asks for the next step), a new user (reads what exists), the owner (sees what waits on them and why).
Flow:
  1. A story moves, an agent ends or a session starts. The main conversation reads the `Next:` line that status prints, or runs `trickster next #id`.
  2. It does that step with the skill or command named, and tells the owner in one line when a part they do not know yet applies.
  3. A setting, skill, stage or command is added in a PR. A test fails until the map has it.
Who can do what: the map ships with trickster and is read only; a project's own stages, skills and overrides join it from its config.
Created / changed: nothing is saved in a project.
Ends / cleanup: none to clean.
Settings: none of its own.
Notifications: none.
Reuse: the stages in `scripts/story/stages.js`, the settings lists in `scripts/lib/config-*.js`, `scripts/story/status.js` and `status-state.js` (what waits on whom), the override reader `scripts/lib/overrides.js`. New: the links between them; none exists (searched
  `workflow`, `nextStep`, `walkthrough` under `scripts`).
Not included: the dashboard page that draws the workflow (the owner, 12-12: later, on the base of #911, with drawn options per part); changing the workflow itself; rewriting skill `orchestrate` (#906 and #661); a tour for new users.
Open questions: none for the draft; the owner's second round decides values 2, 4 and 5.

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
- 1. the test-writer ends 2. status says `Next: build, by the builder or Codex` with the command 3. the builder starts → test: workflow-map
- 1. a PR is approved and green, a second one too 2. the line names the merge train and that it is off, with its setting → test: workflow-map
Failure and recovery:
- 1. a story is in a place the map does not know (an old fact) 2. the line says so and names `trickster story show` → test: workflow-map
Another person or machine:
- 1. a teammate's clone has another profile 2. the same story shows that clone's values → test: workflow-map
Leaving and off:
- 1. a project overrides rule `workflow` 2. its text is used, `trickster next` still answers → test: workflow-map

## Spec values

1. The map is one file, `scripts/story/workflow-map.js`: plain data, no logic. Five kinds of entry, each with an id, a name and one line of plain words: step (stage, who does it, skill or command, what the owner does, what ends it),
   mode, profile, merge route, proof. A step names the settings that change it by their config key and the next step for each end (passed, findings, red, waits).
2. `trickster next [#id]` (no id: every story in flight, one line each) prints at most 6 lines: where it is, what comes next, who, the exact command, what is yours (`Yours: look at the picture and say OK`, or `Yours: nothing`), and
   value 3's line. `--json` too. It reads the story's facts and starts nothing. The same one-line form stands after each story in flight in `trickster story status` and in what a session start prints.
3. Settings in place: a setting is named only when it changes this step now or would (`merge train: off here, work.awayMerge`), with this clone's value and where it is changed. At most 2 per answer.
4. One line for a part that is new to this clone: when a step applies that no fact of this clone ever had (the first picture round, the first merge train), the line adds `new here: <its one line>`. Once per part, then never again.
5. It cannot drift: one test compares the map with the code both ways: every stage, work profile, mode, merge route, shipped skill, agent and `trickster` command is in the map or in its short list "not a workflow part, because …"; every
   name in the map exists. `trickster doctor` does the same for a project's own additions and says what is missing in one line.
6. A project's extension stage, its own skills and agents appear with the line the config gives them; without one, their name and file.
7. Printed from the map, no longer written by hand: the numbered list of rule `workflow`, the walkthrough and the stage, profile and mode words of skill `where`, the table of skill `skills`. The texts keep their form; the finished text is
   in the repository and a test compares it, so agents read plain files as today. A project's override of any of them wins as before.
8. Skill `orchestrate` points to `trickster next` in two places: after every agent's end, and when the owner asks "what now". No step list is copied there.

## Touches

**Files and callers**: new `scripts/story/workflow-map.js`, new `scripts/story/next.js` (the answer), `scripts/story/cli.js` or `bin/trickster.js` (one line), `scripts/story/status-print.js` (the line after each story in flight), `scripts/checks/doctor.js` (value 5).
  Texts: `rules/workflow.md`, `skills/where/SKILL.md`, `skills/skills/SKILL.md`, `skills/orchestrate/SKILL.md`, `skills/orchestrate/notice.md`.
**Old tests**: those that read the three texts, and the status view's lines.
**Lanes**: story, unit, docs.
**Build items**: 5, one part.
**In flight**: after #713 and #877 (both change status and skill `orchestrate`); before or with #906 (docs and rules), which then moves no text that is printed from here.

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

One PR. No config step. The texts keep their form, so overrides go on working.

## Contract

New: `trickster next`. Changed: three texts are printed from the map. Kept: stages, facts, gates, rule names, overrides.

## Test plan

Journey workflow-map (`test/journeys/workflow-map.test.js`):
  1. One story taken through its facts, from To do to Done → the right next step, doer and command at each; "Yours" only where the owner acts
  2. Two PRs ready with the train off → the train's setting is named with its value; at most 2 settings
  3. A part used for the first time → `new here` once, not the second time
  4. An extension stage, an overridden rule, an unknown fact → each its line
Rules (unit tests): map and code agree both ways; the three texts equal what the map prints; every command named in the map is one the CLI knows.
First real run: `trickster next` on every story in flight here, compared with what the session would have done; each difference is settled in the map.
Test files: `test/journeys/workflow-map.test.js`, `test/unit/workflow-map.test.js`

## Critique

Scope round 12-12: first the one data file the orchestrator follows, checked against the real settings; the dashboard page comes later, on the new base of #911.

## Status
draft 1 of 13-12. Next: the critic, then the owner's second round.
