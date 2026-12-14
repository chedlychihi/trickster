<!-- template: spec v4 -->
# The dashboard's built file and the code audit (story #948, part 0 of the new dashboard #404)

Feature: one built file, named in the code, is not counted by the audit's smell count, its near copies and the line limit. Everything else stays as strict as it is.
Goal: the owner, 14-12: "yes build these, with Preact". Preact's built code is one long file that swallows errors by design, so the audit would refuse it.
Who: who develops trickster. A user of trickster sees nothing.
Flow:
  1. This part is merged and released; this repo runs on that version
  2. The base of the new dashboard (#405) adds the file; every gate lets it pass
Who can do what: as today.
Created / changed: `scripts/lib/finished.js` with one name: `scripts/dashboard/assets/app.js`.
Ends / cleanup: none.
Settings: none: a setting would let any project or agent leave files out.
Notifications: none.
Reuse: `sourcesOf` (`scripts/audit/run.js`) and `lintFile` (`scripts/checks/cheap-gates.js`), which every gate calls.
Not included: the file itself, the check that builds it again and compares (#405).
Open questions: none.

## Use cases

- The developer wants the built dashboard to pass every gate when it is committed → Spec value 1
- The owner wants the audit as strict as before when any other file is written → Spec value 2
- The owner wants nobody to hide hand-written code under that name when it is committed → Spec value 3

## User journeys

First and daily:
- 1. the built file is committed 2. commit check, end check, merge gate and audit pass → test: built-file
Failure and recovery:
- 1. a hand-written file has the same text 2. the audit and the line check refuse it → test: built-file
Another person or machine: none: same as First and daily above
Leaving and off: none: nothing is stored or switched on

## Spec values

1. The list holds exactly one path, compared whole, with `/` and in its exact letters. `sourcesOf` leaves it out of smells, near copies and hygiene; `lintFile` leaves it out of the line limit. The secret scan and the size of the install still read it.
2. No pattern, folder or setting; a second name needs a change of this spec. A file of the same name in another folder is read as always.
3. A test of this repo fails when the file exists and `dashboard-src/package.json` does not: no built file without its sources.

## Touches

**Files and callers**: new `scripts/lib/finished.js`, `scripts/audit/run.js`, `scripts/checks/cheap-gates.js`.
**Old tests**: the audit and lint tests stay as they are.
**Lanes**: unit, checks.
**Build items**: 1.
**In flight**: nothing on these files.

## Alternatives and non-goals

A higher number in the smell count's baseline: it would let that many new smells in anywhere. A key in the config: see Settings. Leaving the file out of git and building at install: a user would need the tools.

## Design probe

Uncovered: what stands in the built file is judged by nobody until #405's comparison
General form: a built file is judged by its sources and a comparison, not by its text
Wins: one exception, in one place, seen in every diff
Cost: one name in the code
Changeability: one line
Not applied: a list for other projects

## Rollout

Merged and released before #405. Undo: remove the name.

## Contract

None changed.

## Test plan

Threat model: hand-written code hidden under the name; a second path that passes by letters, slashes or a longer folder.
Journey built-file (`test/journeys/built-file.test.js`): a temp project with the file, 3,000 lines and swallowed errors: commit check, end check's lint and audit pass; the same text as `app2.js`, as `other/scripts/dashboard/assets/app.js` and as `App.js` is refused; a secret in the built file is still found.
Rules (unit tests): the list has one entry; value 3's rule on this repo.
First real run: the audit on this repo before and after: the same numbers.
Test files: `test/journeys/built-file.test.js`

## Critique

Scope: the owner's yes of 14-12 to the one exception, by name.

## Status

14-12: draft.
