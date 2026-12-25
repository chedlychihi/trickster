<!-- template: spec v4 -->
# Trial finds, second part (#1345)

Feature: trial finds 2
Goal: a project taken over from its own workflow can spec, ship and merge without a surprise.
Who: an owner with their own project, at take over and at every ship and merge.
Use case: an owner takes their own project through take over, spec, ship and merge, and each step says early and fully what is wrong or unchecked.
Flow: as today; only the refusals and lines of Spec values change.
Who can do what: as today. No gate is loosened.
Created / changed: nothing new.
Ends / cleanup: none.
Settings: none. Notifications: none.
Reuse: `scripts/audit/doc-templates.js:templateProblems`, `scripts/lib/commit-words.js:unseen`, `scripts/story/clone.js:choreTitle`, `scripts/lanes/unapproved.js` (config readers), `scripts/story/facts.js:codexVerdicts`. New: none.
Not included: running a pull request's new lane command at the merge; naming a hand-written `approved` fact; a new command or setting.

## Use cases

- A spec author wants every missing section named before the yes → Spec value 1
- An owner with a commit rule wants ship's title to pass it → Spec value 2
- An owner wants to know a new lane command did not run here → Spec value 3
- An owner wants to see which verdicts were written by hand → Spec value 4
- An owner taking over wants one story per thing → Spec value 5
- An owner wants the plan check to refuse what can never finish → Spec value 6
- An owner wants a wrong goal named by the key they can edit → Spec value 7

## User journeys

First and daily:
- 1. spec 2. yes 3. ship 4. merge → test: ship-merge
Failure and recovery:
- 1. a section is missing 2. all are named at once 3. fixed → test: spec-ready
Another person or machine: none: same as First and daily above
Leaving and off: none: nothing is created at run time

## Parts

| Part | One concern | Build items |
| --- | --- | --- |
| A | ship and merge say the truth (values 2, 3, 4) | 3 |
| B | spec and take over refuse early (values 1, 5, 6, 7) | 4 |

One pull request.

## Causes

| Find | Cause |
| --- | --- |
| 1 | `scripts/story/ready-check.js:check` never calls the template check. `scripts/audit/doc-templates.js:35-44` stops at the first missing heading (`hard`, `break`), so the section checks wait too |
| 2 | `scripts/ship/ship.js:181` calls `prTitle` on the given title; only `scripts/ship/auto-ship.js:74-75` asks `unseen` first |
| 3 | By design: `scripts/ship/merge-gate.js:runGate` runs the BASE's lanes and commands, so a PR cannot weaken its gate. Not the approval. Nothing says the head's command differs |
| 4 | Meant: `story fact --force` is the repair of the main conversation (`scripts/story/cli.js:193-197`; a subagent is refused there and in `scripts/hooks/fact-guard.js:107`). `scripts/ship/merge.js:97` names only Codex verdicts |
| 5a | `scripts/takeover/plan.js:wanted` and `stories`: an `items[]` title and a `broken[]` title are two jobs (marks `plan:` and `test:`) |
| 5b | `plan.js:faults` accepts `replace`/`retire` on `rules:CLAUDE.md`; `scripts/takeover/check.js:openRow` then says `still there` for ever, as setup writes that file |
| 5c | `scripts/install/setup.js:shapeProblems` checks no goals: a wrong `extras.goals` is refused by the config check as `project.goals`; `answers.project.goals` is dropped in silence (`configOf`) |

## Spec values

1. `spec-ready` and `--agreed` run the audit's `templateProblems` (with `templatesOf`) on a spec not agreed yet; each problem is one `#<id>: the spec is not ready: <audit's words>` line. The audit names every missing or misplaced section and the section checks in one run. `specReady: warn` and `specCases: warn` still only warn. An unmarked spec is not checked, as in the audit.
2. `ship` with a story: title without ref; not `type:` and `unseen(...).strict` → `chore: <title> (a-3)` (`choreTitle`), for create and edit. Else as today. Without a story the title is not touched.
3. Per lane whose command differs between the base's config and the gated commit's, the gate prints after `Merge gate green` (words in Contract). What runs does not change.
4. Each verdict recorded with `--force` that is the latest of its role at the head (or carried to it) prints `Verdict recorded by hand: <role> <VERDICT> at <sha7>: <reason>`; control characters become spaces, 200 characters at most. It refuses nothing.
5. A set-aside test whose title equals a plan item's title gets that item's story: one story, both entries numbered, also on a rerun.
6. `--plan` refuses `retire` and `replace` on `rules:CLAUDE.md`. `skills/setup/takeover.md` says: CLAUDE.md is `keep`; each line that goes is an item with `left`.
7. Goals go in `extras.goals`, the one key that works; both wrong forms are refused naming it.

## Touches

**Files and callers**: `scripts/audit/doc-templates.js` (audit, `cheap-gates.js`), `scripts/story/ready-check.js` (`spec-ready.js:assess`), `scripts/ship/ship.js`, `scripts/ship/auto-ship.js` (drop lines 74-75: ship does it), `scripts/ship/merge-gate.js`, `scripts/lanes/unapproved.js`, `scripts/story/facts.js`, `scripts/ship/merge.js:ready` (merge, trains), `scripts/takeover/plan.js`, `scripts/install/setup.js`, `skills/setup/takeover.md`, `docs/specs/commit-rule.md`.

**Gone or changed**: none: messages keep their words, only more of them come at once

**Old tests**:

| Test file | Do | What, or into which test | Part |
| --- | --- | --- | --- |
| `test/ship/commit-rule-titles.test.js` | keep | auto-ship's `chore:` title now comes from ship | A |
| `test/unit/references.test.js` | keep | one section gone, still one problem | B |
| `test/story/ready-check.test.js`, `test/story/spec-ready-agreed.test.js` and other spec fixtures | update | only a fixture the audit would refuse gets its sections (not run) | B |

**Lanes**: audit's and those the files select (unit, story, ship, merge, install).
**Build items**: 7
**In flight**: #1325 (`commit-rule.md`, its real run). Others: not checked.

The `commit-rule.md` value 9 left plain ship out: its non-goal "A person's own subjects are never changed" suggests on purpose (not proven). Ship already rewrites that title to `a-3:`, so value 9 now names ship too.

## Alternatives and non-goals

- Run the pull request's new command when approved: rejected, the base decides what gates a merge.
- Refuse a merge on a hand verdict: rejected, it is the documented repair.
- One story for any two equal titles: rejected, only the test and plan pair was seen.

## Design probe

Uncovered: a lane whose script changes under the same command: none: the command text is all that is compared here.
General form: each check has one reader (`templateProblems`, `unseen`, the verdict list); no new one.
Wins: five surprises of a first run become one line each.
Cost: one `git show` per gate run, one hook run per ship of an untyped title; neither timed.
Changeability: a new section is data in `TEMPLATES`.
Loop: a refusal opens it, the fixed spec or plan closes it, the same command shows it again; the merge lines ask for no action.

## Rollout

- No config or state change, no migration. Undo: revert the PR.
- A spec agreed before passes `spec-ready` as before; the audit may now list more sections of an old one at once.

## Contract

| Kind | Text |
| --- | --- |
| added, merge output | `Merge gate: warning: lane <name>: this PR changes its command; the gate ran the base's, the new one runs only on GitHub` |
| added, merge output | `Merge gate: warning: lane <name>: this PR adds it; the gate did not run it, it runs only on GitHub` |
| added, `prGate.ci: local` | the same two, ending `did not run at this merge` in place of `runs only on GitHub` (second: `the gate did not run it`) |
| added, changed lane the gate did not select | `Merge gate: warning: lane <name>: this PR changes its command; the gate did not run it, it runs only on GitHub` |
| added, merge output | `Verdict recorded by hand: <role> <VERDICT> at <sha7>: <reason>` |
| added, `audit --plan` | `rules:CLAUDE.md: CLAUDE.md stays, so not retire or replace: use keep, and give each line that goes an items entry with "left"` |
| added, setup | `answers: extras.goals must be a text` |
| added, setup | `answers: project.goals is not an answer: put it in extras.goals` |
| changed, `spec-ready` | template problems, in the audit's words |

## Test plan

Journey spec-ready (`test/story/ready-check.test.js`):
  1. Spec without Design probe, Rollout and Contract → `spec-ready` names all three; `--agreed` writes nothing.
  2. Sections added → agreed.

Journey ship-merge (`test/ship/commit-rule-titles.test.js`, `test/merge/ship-merge.test.js`):
  1. Strict project, `ship --title "Gift vouchers"` and `"a-1: Gift vouchers"` → `chore: gift vouchers (a-1)`.
  2. PR changes one lane command and adds a lane → base's command runs, both warning lines; no change → no line.
  3. A forced verdict at the head → the hand line with its reason; a reviewer's own verdict → none.

Rules (unit and install tests):
- `test/unit/design-probe-lint.test.js`: two missing sections and an empty probe → three problems in one call.
- `test/install/takeover.test.js`: equal titles → one story, both numbered, rerun makes none; `--plan` refuses `replace` and `retire` on CLAUDE.md.
- `test/install/setup-sweep.test.js`: `extras.goals` as a list, and `project.goals`, refused with the lines above, nothing written.

Test files: `test/story/ready-check.test.js`, `test/ship/commit-rule-titles.test.js`, `test/merge/ship-merge.test.js`, `test/unit/design-probe-lint.test.js`, `test/install/takeover.test.js`, `test/install/setup-sweep.test.js`

## Open questions

Recommended answers taken, no question asked.

| Question | Taken |
| --- | --- |
| New lane command: run it at the merge, or say it did not run? | say it |
| Hand verdict: refuse, or name it? | name it |
| Ship: rewrite a given title in a strict project? | yes, only an untyped one with a story |
| CLAUDE.md `retire`/`replace`: refuse at `--plan`? | yes |

## Status

25-12: spec written; no critic yet, no owner line, no test, no code.
