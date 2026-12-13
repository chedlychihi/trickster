<!-- template: spec v4 -->
# Trickster's structure: light, with parts you choose and settings in one place (story #661)

Feature: the plan for trickster's own shape in five steps: numbers that may not grow, one list of settings, a small core with optional parts, packs of good practice, and a Settings page. This file holds the order, the line between core and parts and
  the rules every step keeps; each step is its own story with its own spec.
Goal: the owner, 05-12: after the switch to the first user project, trickster becomes "performant, flexible, lightweight, organised", and each part of the workflow has settings. Measured 13-12: 382 files in `scripts/` (2.1 MB), 18 agents, 25 skills,
  204 KB of text for agents, skills and rules; the descriptions alone cost 6,200 characters in every session; `trickster --version` takes 0.24 s, `trickster story show` 3.2 s (#843 names the cause). An installed copy loads everything, also what a
  project never uses.
Who: the owner; every project that installs trickster; a newcomer who has to learn it.
Flow:
  1. Measure: a budget per number, checked in CI.
  2. Settings: one list of every setting, changeable for this PC without a PR (#631).
  3. Core and parts: the core works alone; the rest is switched on.
  4. Packs: good practice per area, chosen at setup.
  5. The Settings page, drawn from the list of step 2, on the new dashboard base (#911).
Who can do what: a project's owner chooses parts and packs; safety gates are in the core and are no part, pack or local setting.
Created / changed: step by step, in the steps' own specs.
Ends / cleanup: a part switched off loads no text and starts no hook; its data stays.
Settings: step 2 is about them.
Notifications: none.
Reuse: `scripts/audit/baseline.js` with its areas and `scripts/audit/doc-sizes.js` (a ceiling that only goes down), `test/helpers/git-count.js` (counts instead of seconds, #914), the work profiles in `scripts/lib/config-work.js`, the draft of #631
  (`docs/specs/session-settings.md` on its branch), the workflow map (#874). A project's own extensions stay what they are; parts are trickster's own.
Not included: removing a feature; a paid or hosted version; a marketplace for other people's packs; moving the repository to another language.
Open questions: none.

## Use cases

- The owner wants trickster to stay light when features are added → Spec value 2
- The owner wants to change how a part works today without a PR when they work alone → Spec value 3
- A small project wants only stories, checks and the merge gate when it installs trickster → Spec value 4
- A project that needs the dashboard later wants to switch it on when the time comes → Spec value 5
- A project wants every guard to stay when it switches parts off → Spec value 6
- The owner wants to see every setting with its value and its source when something behaves oddly → Spec value 8
- A project already on trickster wants nothing to change when it updates → Spec value 9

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

1. Order: 1 measure, 2 settings, 3 core and parts, 4 packs, 5 page (the owner, 05-12). Each step is a story of its own. Step 1 may be built now, since it changes nothing for users. Steps 2 to 5 start after the first user project has worked with
   trickster for two weeks, so that real use decides what is core.
2. Step 1, budgets, counted and not timed, because a shared machine's clock is no gate. A ceiling each, today's number: characters a session loads before the first word, size of the installed copy, and for `story show`, `story list`, `trickster check`
   with nothing to do and the hooks of one shell command: programs started, files read, modules loaded. One more area, `budgets`, in `scripts/audit/baseline.js`, with its rule: a ceiling only goes down; raising it needs the owner and a reason in the PR.
   Sizes and loaded modules may go over their ceiling by 5%, as the docs limit allows, so that ordinary work fits; programs started and files read are exact (the owner, 13-12). Seconds are printed beside it and never fail.
3. Step 2 is #631: `trickster set` for this clone or this session, `trickster settings` with every value and its source, safety gates refused with their reason. Its draft of 03-12 is first brought up to the code of today. What the review
   looks for: code that reads a tunable value past the config reader.
4. Step 3, the line between core and parts. Core: stories, facts, specs, tests first, checks, ship, the merge gate, every guard, and the agents test-writer, builder, card-reviewer, security-reviewer, spec-reviewer. Parts: dashboard; Codex; screens
   (pictures, targets, UX review); merge train; research (references, comparable products); learning (retro, session lessons, docs checks). Step 3's spec gives a table with every agent, skill, rule and hook, each in exactly one place; the
   owner confirms it then.
5. How a part is switched off, from the Claude Code docs read on 13-12: one skill, agent or hook of a plugin cannot be switched off for a project, only a whole plugin can. One repository may hold several plugins that depend on each other,
   fixed to one commit. So a part is a plugin of its own in this repository: `trickster` is the core, `trickster-dashboard` and the others depend on it, all with one version. On or off is the project's decision, in its
   `.claude/settings.json`, through `trickster parts on|off <name>`. The pinned copy stays one and holds all code. Step 3 begins with a trial of one part on both systems; if it fails, the owner gets the other way: one plugin, and hooks that do
   nothing for a part that is off.
6. Guards are never part of a part: the shell guard, the fact guard, the secret scan, the pinned-copy check, the merge gate. The core never loads a part's code to start: today it does (`config.js` reads `dashboard/tokens`, `statusline.js`
   `dashboard/running`, `orchestrate.js` three dashboard files, `cli-cards.js` `codex/kinds`). A test starts the core with every part's folder missing.
7. Step 4, packs: rules only, no code, chosen at setup. Which packs come first is decided with the first user project's experience; until then today's rules stay where they are.
8. Step 5, the page: one list by part, each setting with its value, its source in #631's words (session, clone, team, default), one line of what it does from the workflow map, and a control where it may be changed. A safety gate is shown with its
   reason and no control. It stands on the base of #911.
9. An update switches nothing off: the update installs every part for a project that had them all, and says in one line which parts are on. Only a new setup proposes fewer. A part that is renamed later gets a repair step. One word per switch: where a
   setting already says on or off for a thing that becomes a part (`codex.enabled`), it stays the PC's "can it run here", and the part is the project's "do we use it".

## Touches

**Files and callers**: step 1: `scripts/audit/baseline.js`, `scripts/audit/run.js`, new `scripts/audit/budgets.js`. The later steps' files are under Rollout.
**Old tests**: named in each step's spec.
**Lanes**: docs for this story.
**Build items**: none here; step 1 has 3.
**In flight**: #906 leaves "which rules and skills the light core keeps" to value 4 here. #874 and #911 come before step 5.

## Alternatives and non-goals

One plugin that hides its parts: the docs offer no way to hide a plugin's skill or agent for one project, and its text would still be loaded. Parts copied into a project's own `.claude/` folder: they would be the project's files, to be kept in step by
hand. Deleting what is little used: the owner wants every feature kept. Parts first, numbers later: nobody could say whether it got lighter. Seconds as a gate: tried for the dashboard, too noisy.

## Design probe

Uncovered: which packs a project wants → decided after two weeks of real use
General form: a part is a plugin on the core; a project's extension stays the way to add one's own
Wins: step 1 stops the growth now; later a small project loads a third of the text
Cost: step 3 moves many files and adds plugins to release together; it waits for real use on purpose
Changeability: a new feature is a part from its first day, or says why it is core

## Rollout

Step 1 at once, the rest after two weeks of real use. Each step ships alone and is useful alone.
Files of the later steps, named in their own specs: step 2, see #631; step 3, `.claude-plugin/`, `hooks/hooks.json`, `bin/trickster.js`, `scripts/install/setup.js`, `scripts/lib/config.js` and the files of value 6, `scripts/lib/migrations.js`;
  step 5, the base of #911.

## Contract

Kept through all steps: command names, the state, overrides and extensions, the gates. New in step 3: the part plugins and `trickster parts`.

## Test plan

Threat model: a part that is switched off takes a guard with it, or a guard needs a part's code and fails open.
Journey structure-parts (`test/journeys/structure-parts.test.js`, written with step 3):
  1. The core alone → no part's skill, agent, hook or command; a part's command typed → one line names the part and how to switch it on
  2. A part on, then off → listed, then gone, its data kept; a second clone has the same parts
  3. Every part off → each guard refuses as before; the core starts with the parts' folders missing
  4. An update of a project that had everything → everything on, one line says so
Rules (unit tests, step 1): each budget is counted the same twice; a higher count fails with both values; seconds never fail.
First real run: step 1's counts for this repository and for the first user project.
Test files: `test/unit/budgets.test.js` (step 1), `test/journeys/structure-parts.test.js` (step 3)

## Critique

Vision of 05-12: light, optional packs, a Settings page; plan now, build after the switch to the first user project. The owner put #661 into the running plan on 12-12.
Critic: spec-reviewer 13-12 at ae9d2109, 10 findings
- a plugin cannot hide single parts for one project → Spec value 5, checked in the docs
- the core loads parts' code today → Spec value 6
- agents, skills and hooks without a place; guards inside parts → Spec values 4 and 6
- seconds are noisy, counts are not → Spec value 2
- the ceiling system exists → Reuse, Spec value 2
- found while building: an exact size makes nearly every PR red → 5% for sizes and modules, Spec value 2
- what an update does with parts → Spec value 9
- two switches for Codex → Spec value 9
- packs too early → Spec value 7
- words and rules that differ from #631 and #906 → Spec values 3 and 8, Touches
- "unused for 60 days" had no source → dropped; no threat model → Test plan
Owner: agreed 13-12, values 90bb30cc, main 11695b483
Checked: 13-12 at main db01b77aa, main since 13-12 noon changed no file of step 1 (scripts/audit/baseline.js, run.js); steps 2 to 5 wait on purpose

## Status

agreed 13-12 by the owner, all values as written. Step 1 (value 2, budgets) built; steps 2 to 5 not yet.
