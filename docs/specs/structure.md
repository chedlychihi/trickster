<!-- template: spec v4 -->
# Trickster's structure: light, with parts you choose and settings in one place (story #661)

Feature: the plan for trickster's own shape in five steps: numbers that may not grow, one list of settings, a small core with optional parts, packs of good practice, and a Settings page. This file is the plan and its rules; each step is its own
  story with its own spec.
Goal: the owner, 05-12: after the switch to the first user project, trickster becomes "performant, flexible, lightweight, organised", and each part of the workflow has settings. Measured 13-12: 382 script files (2.1 MB), 18 agents, 25 skills, 22 rules
  (204 KB of text); the list of agents and skills costs 6,200 characters in every session; `trickster --version` takes 0.24 s, `trickster story show` 3.2 s (#843 names the cause). An installed copy holds everything, also what a project never uses.
Who: the owner; every project that installs trickster; a newcomer who has to learn it.
Flow:
  1. Measure: a budget per number, checked in CI.
  2. Settings: one list of every setting, changeable for this PC without a PR (#631).
  3. Core and parts: the core works alone; the rest is switched on.
  4. Packs: good practice per area, chosen at setup.
  5. The Settings page, drawn from the list of step 2, on the new dashboard base (#911).
Who can do what: a project's owner chooses parts and packs; safety gates are in the core and are no part, pack or local setting.
Created / changed: step by step, in the steps' own specs.
Ends / cleanup: a part switched off loads no text and runs no hook; its data stays.
Settings: step 2 is about them.
Notifications: none.
Reuse: the work profiles and their settings (`scripts/lib/config-work.js`, `scripts/lib/config-profiles.js`), the agreed draft of #631 (`docs/specs/session-settings.md` on its branch), the extensions and overrides of `docs/specs/trickster.md`, the doc size
  check (#910), the workflow map (#874).
Not included: removing a feature; a paid or hosted version; a marketplace for other people's packs; moving the repository to another language.
Open questions: none for the draft; the owner's second round decides the start (value 1), the core (value 4) and the first packs (value 6).

## Use cases

- The owner wants trickster to stay fast when features are added → Spec value 2
- The owner wants to change how a part works today without a PR when they work alone → Spec value 3
- A small project wants only stories, checks and the merge gate when it installs trickster → Spec value 4
- A project that needs the dashboard later wants to switch it on when the time comes → Spec value 5
- A web project wants design rules, a command line tool wants none, when setup asks → Spec value 6
- The owner wants to see every setting with its value and its source when something behaves oddly → Spec value 7
- A project already on trickster wants nothing to change when it updates → Spec value 8

## User journeys

First and daily:
- 1. setup proposes the core and the parts that fit the project 2. the owner picks 3. the session lists only those → test: structure-parts
Failure and recovery:
- 1. a command of a part that is off is typed 2. one line says which part it is and how to switch it on → test: structure-parts
Another person or machine:
- 1. a teammate clones 2. the same parts are on, their own local settings are not → test: structure-parts
Leaving and off:
- 1. a part is switched off 2. its skills, agents and hooks are gone from the next session, its data stays → test: structure-parts

## Spec values

1. Order: 1 measure, 2 settings, 3 core and parts, 4 packs, 5 page (the owner, 05-12). Each step is a story of its own. Start: step 1 may be built now, since it changes nothing for users; steps 2 to 5 after the first user project has worked
   with trickster for two weeks, so that real use decides what is core.
2. Step 1, budgets, each with today's number as the ceiling, which may only go down or be raised by the owner: characters a session loads before the first word (agents, skills, the start text), time of the everyday commands on a list of 700 stories
   (`story show`, `story list`, `check --light` with nothing to do), time of the hooks on one shell command, size of the installed copy. A CI lane compares; a worse number fails with the two values.
3. Step 2 is #631: `trickster set <key> <value>` for this clone or this session, `trickster settings` with every value and its source, safety gates refused with their reason. Its draft of 03-12 is brought up to the code of today first. A
   value that is written in the code and not in the list is a finding of the review.
4. Step 3, the core: stories, facts, specs, checks, ship, the merge gate, the guards, the agents test-writer, builder, card-reviewer and security-reviewer. Parts, each a folder with its own list of skills, agents, hooks, commands and settings: dashboard, Codex,
   screens (pictures, targets, UX review), merge train, references and research, learn and retro, importer. The core never loads a part's code to start.
5. A part is on or off in the project's config, per part, not per profile. Off means: not in the session's lists, no hook, no command but the one line that names it. `trickster doctor` names a part that is on and was not used in 60 days.
6. Step 4, packs: rules only, no code. A pack is a folder of rules and references for one area: design, code, tests, files and names, specs, wording. Setup proposes by what the project is; nothing is on without a yes. The rules of today that are taste
   and not workflow (`taste`, `web-design`, `ux-references`, `visual-templates`) become the first pack, design. A project's own rule of the same name wins, as today.
7. Step 5, the page: one list by part, each setting with its value, its source (default, project, this PC, this session), one line of what it does from the workflow map, and a control where it may be changed. A safety gate is shown with its reason and no
   control.
8. An update switches nothing off: a project that has no list of parts gets all of them on, by a config step. Only a new setup proposes fewer.

## Touches

**Files and callers**: none in this story: it holds the plan. Step 1: new `scripts/audit/budgets.js`, its baseline beside the others, one lane. Step 2: see #631. Step 3: `.claude-plugin/plugin.json`, `hooks/hooks.json`, `bin/trickster.js`, `scripts/install/setup.js`,
  `scripts/lib/migrations.js`. Step 4: `rules/`, skill `setup`. Step 5: the base of #911.
**Old tests**: named in each step's spec.
**Lanes**: docs for this story.
**Build items**: none here; step 1 has 3.
**In flight**: #906 (docs and rules), #874 (the map) and #911 (the dashboard base) come first; steps 3 and 5 rest on them.

## Alternatives and non-goals

Several plugins instead of parts: each with its own version, and a project would have to keep them in step. Deleting what is little used: the owner wants every feature kept. Parts first, numbers later: nobody could say whether it got lighter.
Everything off by default: an update would break the projects that use it.

## Design probe

Uncovered: none known
General form: a part, a pack and a project's extension have the same form: a folder with a list of what it adds
Wins: step 1 stops the growth now; later a small project reads a third of the text
Cost: step 3 moves many files; it waits for real use on purpose
Changeability: a new feature is a part from its first day

## Rollout

Step 1 at once, the rest after two weeks of real use. Each step ships alone and is useful alone.

## Contract

Kept through all steps: command names, the state, overrides and extensions, the gates. New in step 3: `parts` in the config.

## Test plan

Journey structure-parts (`test/journeys/structure-parts.test.js`, written with step 3):
  1. Setup with the core alone → no part's skill, agent, hook or command; the one line when a part's command is typed
  2. A part on, then off → listed, then gone, its data kept; a second clone has the same parts
  3. An update of a project without the list → everything on as before
Rules (unit tests, step 1): each budget is measured and compared; a worse number fails with both values.
First real run: step 1's numbers for this repository and for the first user project.
Test files: `test/unit/budgets.test.js` (step 1), `test/journeys/structure-parts.test.js` (step 3)

## Critique

Vision of 05-12: light, optional packs, a Settings page; plan now, build after the switch to the first user project. The owner put #661 into the running plan on 12-12, as its last story but three.

## Status
draft 1 of 13-12. Next: the critic, then the owner's second round.
