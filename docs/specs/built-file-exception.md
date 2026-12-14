<!-- template: spec v4 -->
# The dashboard's built file and the code audit (story #948, part 0 of the new dashboard #404)

Feature: one built file, named in the code, is not counted by the audit's smell count, its near copies and the line limit. Everything else stays as strict as it is.
Goal: the owner, 14-12: "yes build these, with Preact". Preact's built code is one long file that swallows errors by design, so the audit would refuse it.
Who: who develops trickster. A user of trickster sees nothing.
Flow:
  1. This part is merged and its tag is cut; `trickster update` runs in this repo's clone, whose copy judges commits and end checks; the merge of #405 runs with that copy too
  2. The base of the new dashboard (#405) adds the file, its sources and the comparison in one PR; audit and line limit let it pass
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

1. The list holds exactly one path, compared whole, with `/` and in its exact letters. `sourcesOf` leaves it out of smells, near copies and hygiene, only when `dashboard-src/package.json` is in the same tree; `lintFile` leaves it out of the line limit. What still reads it: the secret scan, the size of the install, and this repo's own tests over `scripts/` (no `process.exit`, the dashboard's styles). When one of them refuses real built code, #405 brings the rule, not this story.
2. No pattern, folder or setting; a second name needs the owner. The list says so in a comment with this spec's path, and so does the failure text of its test. A file of the same name in another folder is read as always.
3. Until #405 the file does not exist and a hand-written one is refused by the audit (value 1). From #405 on, its check builds again and compares; #405 may not merge without it.

## Touches

**Files and callers**: new `scripts/lib/finished.js`, `scripts/audit/run.js`, `scripts/checks/cheap-gates.js`.
**Old tests**: the audit and lint tests stay as they are.
**Lanes**: unit, checks.
**Build items**: 1.
**In flight**: nothing on these files.

## Alternatives and non-goals

A higher number in the smell count's baseline: it would let that many new smells in anywhere. A key in the config: see Settings. Leaving the file out of git and building at install: a user would need the tools.

## Design probe

Uncovered: none after #405's comparison; before it the audit still refuses the file
General form: a built file is judged by its sources and a comparison, not by its text
Wins: one exception, in one place, seen in every diff
Cost: one name in the code
Changeability: one line
Not applied: a list for other projects

## Rollout

Order: 1. merge, 2. the tag, 3. `trickster update` here, 4. the first commit of #405. Undo: remove the name.

## Contract

None changed.

## Test plan

Threat model: hand-written code hidden under the name; a second path that passes by letters, slashes or a longer folder.
Journey built-file (`test/journeys/built-file.test.js`): a temp project with sources and the built file, one line of 60 KB and 3,000 lines with swallowed errors: commit check, end check's lint and audit pass; without the sources the audit refuses it; the same text as `app2.js` and as `other/scripts/dashboard/assets/app.js` is refused; a secret in the built file is still found.
Rules (unit tests): the list has one entry; `scripts/dashboard/assets/App.js` and a longer folder are not the name, the path with `\` is (names given as text, since Windows takes `App.js` and `app.js` for one file).
First real run: the audit on this repo before and after: the same numbers.
Test files: `test/journeys/built-file.test.js`

## Critique

Scope: the owner's yes of 14-12 to the one exception, by name.
Critic: spec-reviewer 14-12 at 290d06107, 5 findings
- Gates that still read the file are not named → Spec value 1
- Nobody judges the file before the comparison → Spec value 1: only with its sources; Spec value 3
- The order has more steps → Spec value 3, Rollout
- A quiet second name → Spec value 2
- `App.js` and `app.js` are one file on Windows → Spec value 1: tested as text
Owner: recommended answers, unattended 14-12, values 6a3d14bf, main 40089ee2c

## Status

14-12: the critic's findings are in. Next: failing tests, then the build.
