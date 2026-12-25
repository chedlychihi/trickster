<!-- template: spec v4 -->
# Commit rule: trickster's own commits and titles pass a project's rule (#1325)

Feature: commit rule
Goal: a project with a commit rule or a title check can use the whole flow.
Who: a friend with their own project; every agent that works there.
Flow: an agent commits its failing tests in the project's subject form, plus `Tests first: <what>` in the body; the gate counts it; trickster's own commits and titles pass the same rule.
Who can do what: as today. `--no-verify` stays refused.
Created / changed: `scripts/lib/commit-words.js`, `spec-ready --subject`.
Ends / cleanup: none.
Settings: none. Notifications: none.
Reuse: `scripts/checks/feature-tests.js:testsFirst`; `scripts/story/clone.js:prTitle`, `refIn`, `titleWithoutRef`. New: `scripts/lib/commit-words.js` (none exists).
Not included: `Version <v>` and `Merge …` subjects; a rule checked only in CI: trickster's real commits stay plain there.

Came out of the release trial's spec `trial-finds.md` (#1307, its part A); files, callers, causes and old tests: `trial-finds-data.md`, rows of part A. The numbers of values and build items are kept.

## Build items

5. One label test: a line starting `Tests first:` anywhere in the message. Used by feature-tests (both places), `Cards.testsFirst`, `collect.js:firstCommit`; `partial.js` counts `wip:` runs the same way. Log format `%x01%B%x02`, files only after `\x02`; no message: the subject. `fact-check` accepts any commit of `testsFirst(...).tests`. `Cards.testsFirst` takes the first labelled commit that touches a test file and refuses one that also touches code, judged by `feature-tests.js:isCodeFile(file, config)` as the gate (`cli-cards.js` passes the config).
6. `commit-words.js`. Real commits (`spec-agree.js`, `traps.js`, `fresh-repo.js`): as today, if refused once more with `chore:`. Commits no hook sees (`collect.js`, `shared-branch.js`): ask `git hook run --ignore-missing commit-msg -- <absolute temp file>` in the main checkout, never in a job's clone or stage; an unknown command counts as no hook. `Co-Authored-By` stays the last paragraph. `spec-ready` takes `--subject`; today's words are then the body's first line. Both forms refused: commit the `chore:` one and print the hook's first line, so a collected job is never lost. A commitlint config is `commitlint.config.*`, `.commitlintrc*` or a `commitlint` key in `package.json`, at the top.
7. PR title as value 9, for ship, auto-ship and the draft.
8. Texts: rule `feature-spec` holds the form; agents/builder.md, agents/test-writer.md, `pr-format`, `hotfix`, skills/feature-build/SKILL.md and the refusal in `cards.js` follow.

## Use cases

- A friend with a commit rule wants the flow to work → Spec value 5
- A friend with a title check wants ship to pass it → Spec value 9

## User journeys

First and daily: 1. commit rule on 2. spec agreed 3. tests committed 4. code 5. ship → test: rule
Failure and recovery: 1. both forms refused 2. the hook's line and `--subject` are named 3. again → test: rule
Another person or machine: 1. an old branch with `Tests first:` subjects 2. the gate still passes → test: rule
Leaving and off: none: a project without a rule sees today's words

## Parts

| Part | One concern | Build items |
| --- | --- | --- |
| A | trickster's words pass a project's rule | 4 |

## Spec values

5. A line starting `Tests first:` anywhere in the message counts. The rules on files and order do not change.
6. An agent writes the subject in the project's form. Refused with the body line too: it reports BLOCKED. Never `--no-verify`.
7. trickster's own commits keep today's words; a project that refuses them gets `chore: <words>`, first letter lower case, header cut at 100 characters; the body keeps the words unchanged, wrapped at 100. A project is strict when its `commit-msg` hook refuses, or, for commits no hook sees, when it has a commitlint config and no hook.
8. Any other rule: `story spec-ready --subject "<text>"`.
9. A title `type: x` or `type(scope): x` with a lower-case type gets ` (a-12)` at its end; any other stays `a-12: x`. The draft of a `type:` title gets the same end; in a strict project (value 7, the same function) ship (with a story, trial-finds-2 value 2), auto-ship and the draft use `chore: <title> (a-12)`, cut as in value 7; any other draft keeps `#a-12: x (draft)`, the two others have no `(draft)`.

## Touches

**Files and callers**: `trial-finds-data.md`, items 5 to 8.
**Gone or changed**: changed `branch needs a "Tests first:" commit` (A); changed `is not Tests first:` (A)
**Old tests**: 

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/story/fact-recording.test.js` | update | new refusal words, where asserted | A |
| `test/story/phase4-tests-first.test.js` | keep | | A |
| `test/unit/check-github.test.js` | update | the draft's title, value 9 | A |
| `test/helpers/legacy-phase3-1.js` | keep | its `commitsOf` input follows the log format if it builds one | A |

**Lanes**: ship, unit, story
**Build items**: 4
**In flight**: #1307 (merged first), #1317 (`skills/setup/SKILL.md` only)

## Alternatives and non-goals

- A person's own subjects are never changed.

## Design probe

Uncovered: a title length limit → Not included.
General form: `commit-words.js` decides a commit's form.
Wins: commitlint projects work.
Cost: one hook run per own commit (not timed).
Changeability: one file.
Loop: a refused commit opens it, `--subject` closes it, the refusal names both.

## Rollout

- An older pinned copy refuses the body line until it is updated.
- Undo: revert the PR.

## Contract

| Kind | Text |
| --- | --- |
| changed, gate | a `Tests first:` line anywhere in the message counts |
| added, flag | `story spec-ready --subject "<text>"` |

## Test plan

Journey rule (`test/story/commit-rule.test.js`), with a `commit-msg` hook that is a node script:
  1. `spec-ready --agreed` commits; with no hook the subject is today's.
  2. `test: x` with the line in a body of several lines counts for the gate, card order and collect.
  3. Refused: both forms → spec unchanged, hook's line and `--subject` named.
  4. An old subject passes; the line after code does not; a labelled commit with code is refused by card order; fact-check takes a later qualifying commit.
  5. `feat: x` → `feat: x (a-1)`, read back; `type:` draft; `Fix: x` keeps the front ref; auto-ship in a strict project.

Rules (unit tests, `test/unit/commit-words.test.js`): no hook; hook refuses; commitlint without hook; `git hook` unknown; `Co-Authored-By` last; 100 characters.

Real run: the last trial, a fresh repository with a commit hook, spec to merge.

Test files: `test/story/commit-rule.test.js`, `test/unit/commit-words.test.js`

## Critique

Read twice as part of #1307; every finding on part A is taken there.

Critic: spec-reviewer 24-12 at 189a55cb, 6 findings

- The `chore:` words and the title forms were not exact → taken, values 7 and 9 (user's yes).
- New steps would make older workflow files unknown → taken, build item 11.
- The card order judged code differently from the gate → taken, build item 5.
- Refusal, commitlint, `--subject` and draft cases were open → taken, build items 6 and 7, value 9 (user's yes).
- `unapproved` still reached the retro through ship → taken, build item 9.
- The one reader's places and the settings line were open → taken, build item 12, Contract.
Owner: recommended answers, unattended 24-12, values f9f7af40, main 511bb21ec

## Status

24-12: tests written and failing (ce1f4395).
25-12: built, items 5 to 8; the real run (last trial) is open.
