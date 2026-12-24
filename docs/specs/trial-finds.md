<!-- template: spec v4 -->
# Release trial finds: a commit rule, and a first hour that says nothing false (#1307)

Feature: trial finds
Goal: a project with a commit rule or a PR title check can use the whole flow, and the first hour with trickster says nothing false.
Who: a friend with their own project; every agent that commits there.
Flow:
  1. An agent commits its failing tests → subject in the project's form, plus the body line `Tests first: <what>` → the gate counts it.
  2. trickster commits by itself → its usual subject where the rule takes it, else `chore: <words>` with the words in the body.
  3. `trickster ship --title "feat: x"` → PR title `feat: x (a-12)`.
Who can do what: nothing new; `--no-verify` stays refused.
Settings: none. Notifications: none. No question at setup.
Reuse: `scripts/checks/feature-tests.js:testsFirst` (the one label test, read over the whole message); `scripts/story/clone.js:prTitle`, `refIn`, `titleWithoutRef`; `scripts/lib/runs.js:recordRed`. New: `scripts/lib/commit-words.js` (none exists).

## Root causes

| Find | Cause (trial project, code) |
| --- | --- |
| 1 commit rule | The label `Tests first:` is read from the subject only (`scripts/checks/feature-tests.js`, `scripts/story/cards.js`, `scripts/codex/collect.js`). trickster's own subjects have one fixed form. scripts/ship/ship.js puts `a-12:` before every title. |
| 2 template | `scripts/takeover/survey.js:fileParts`: any `.md` with an open box is a plan file. |
| 3 notices | `scripts/install/update.js` prints a state step's notice whether or not the step changed anything; a fresh clone runs every step. |
| 4 "failed" | scripts/lanes/check.js hands an unapproved lane to the saved cause as a red lane. |
| 5 retro story | The first check, unapproved → `recordRed` files `red-check` → no story on the branch → scripts/story/retro-log.js makes "[Retro] Session problems" with empty details → drift "no description". Read in the trial's `stories.json` and `runs.jsonl`. |
| 6 `.claude/rules` | Covered by #1298 part C: its audit lists and reads them, and its take-over files that audit. Its spec keeps them out of the take-over table on purpose. Left out here. |

## Build items

Part A, the commit rule (ships first):

1. One label test: a line starting `Tests first:` anywhere in the commit message, subject or body. Used by feature-tests (both places), `Cards.testsFirst` (its log format in scripts/story/cli-cards.js reads the whole message), and `collect.js:firstCommit`. `scripts/codex/partial.js` counts its `wip:` runs in the whole message too. The refusal texts of `fact-check.js` and `cards.js` name the body line.
2. `scripts/lib/commit-words.js`: words in, subject and body out. Used by `spec-agree.js`, `scripts/story/shared-branch.js`, `scripts/codex/collect.js` (both commits), `scripts/install/fresh-repo.js`, `scripts/lib/traps.js`. `story spec-ready` takes `--subject "<text>"`.
3. PR title: a conventional title gets the ref at its end. `clone.js` reads and strips both places; scripts/ship/ship.js builds it.
4. Texts, short: rule `feature-spec` holds the form; agents/builder.md, agents/test-writer.md and the skill `pr-format` point at it.

Part B, the first hour:

5. An unapproved lane is no failure and no problem: not in the saved cause's failed lanes, not in `recordRed` (check and ship). A real red lane beside it still is. A new session story gets one line of details, so a real one is no drift.
6. A template is never a plan file; a state step's notice prints only when `stories.json` changed, and step 19 loses its notice.

## Use cases

- A friend with a commit rule wants to agree a spec → Spec value 4
- An agent there wants its tests-first commit to count → Spec value 1
- A friend with a PR title check wants ship to pass it → Spec value 6
- A friend with any other rule (ticket numbers) wants a way through → Spec value 5
- A new user wants the audit to leave their templates alone → Spec value 7
- A new user wants update and check to say only what is true → Spec value 8

## User journeys

First and daily:
- 1. commit rule on 2. spec agreed 3. tests committed 4. code 5. ship → test: rule
- 1. first update 2. first check, lane not approved 3. status → test: first-hour
Failure and recovery: 1. both subjects refused 2. the hook's line is shown 3. `--subject` or the agent's own subject passes → test: rule
Another person or machine: 1. an old branch with `Tests first:` subjects 2. the gate still passes → test: rule
Leaving and off: none: no rule in the project, nothing changes.

## Parts

| Part | One concern | Build items |
| --- | --- | --- |
| A | trickster's words pass a project's rule | 4 |
| B | the first hour says nothing false | 2 |

## Spec values

1. The gate counts a commit whose message has a line starting `Tests first:` (any letter case), that changes a test file, before the first code commit. The files and order rules do not change.
2. An agent writes the subject in the project's own form. Where that cannot start `Tests first:`, the second `-m` is `Tests first: <what>`.
3. A rule that refuses that too: the agent reports BLOCKED with the hook's line. Never `--no-verify`.
4. trickster's own commit keeps today's subject, unless the project is strict: its `commit-msg` hook refuses that subject (`git hook run commit-msg`), or it has no such hook and has a commitlint config. Then the subject is `chore: <words, lower-case start, 100 characters at most>` and the body holds the words as today.
5. `story spec-ready <id> --agreed|--unattended --subject "<text>"` uses that subject. A refused commit leaves the spec as it was and names this flag and the hook's first line.
6. A `--title` starting `word:` or `word(scope):` becomes `<title> (<ref>)`; any other stays `<ref>: <title>`.
7. No plan file, in root, `docs/` or `.github/`, any letter case: `pull_request_template` and `issue_template` (with or without `.md`, `.txt`), and every file in folders of those two names.
8. A clone without stories gets no story migration notice. An unapproved lane is "not approved yet", never "failed".

## Touches

Paths without code marks are also named by a running story.

**Files and callers**:

| File | Change | Callers |
| --- | --- | --- |
| `scripts/checks/feature-tests.js` | label test; commits carry the message | gate, `fact-check.js`, `tool-facts.js`, `collect.js`, `cheap-gates.js` |
| `scripts/story/cards.js`, scripts/story/cli-cards.js | `testsFirst`, `commitsOf`, log format | `story card review` |
| `scripts/story/fact-check.js` | refusal words | stop and hand-back hooks |
| `scripts/codex/collect.js`, `scripts/codex/partial.js` | items 1, 2 | `trickster codex collect` |
| `scripts/lib/commit-words.js` | new | the five in item 2 |
| `scripts/story/spec-agree.js`, `scripts/story/shared-branch.js` | commit words; `--subject` (parsed where `--agreed` is) | `story spec-ready`, shared branch |
| `scripts/install/fresh-repo.js`, `scripts/lib/traps.js` | commit words | setup, `traps flush` |
| `scripts/story/clone.js`, scripts/ship/ship.js | title | ship, `restore.js`, `watcher.js`, `ship/story.js` |
| scripts/lanes/check.js, `scripts/lib/runs.js` | item 5 | check, ship, train |
| scripts/story/retro-log.js | `sessionStory` details | every retro recorder |
| `scripts/takeover/survey.js` | skip templates | `trickster audit` |
| `scripts/install/update.js`, `scripts/lib/migrations.js` | notices | `trickster update` |
| `rules/feature-spec.md`, agents/builder.md, agents/test-writer.md, `skills/pr-format/SKILL.md` | texts | agents |

**Gone or changed**: changed `branch needs a "Tests first:" commit` (A); changed `is not Tests first:` (A); gone `the plan is the open batch of at most 3 features` (B)

**Old tests** (names searched; `trickster tests old` had no names to go by yet):

| Test file | Do | What, or into which test | Part |
| --- | --- | --- | --- |
| `test/story/fact-recording.test.js` | update | the new refusal words, where asserted | A |
| `test/helpers/legacy-phase3-1.js` | keep | its `commitsOf` input gets the new log format only if it builds one | A |

**Lanes**: unit, story, install and those the files select; each new test file joins its area lane.
**Build items**: 6
**In flight**: all four rebase on whichever merges first; A is small and should not wait.

| File | Also named by |
| --- | --- |
| agents/builder.md | #689, #1298, #1304 |
| agents/test-writer.md | #689, #1298 |
| scripts/ship/ship.js, scripts/story/cli-cards.js, scripts/story/retro-log.js | #689 |
| scripts/lanes/check.js | #1300 |

## Alternatives and non-goals

| Way for find 1 | Verdict |
| --- | --- |
| Gate also reads `type: tests first` | lost: conventional rules only |
| Drop the label; the recorded fact and the files decide | lost: any earlier test change would count, and Light mode records that fact itself |
| A config key, or parsing the project's rule | lost: a question at setup, or a parser for every tool |
| A git trailer with its own key | lost: a second word to learn and check |
| The same words on any message line; own commits ask the project's hook | **picked**: one regular expression, any subject rule |

Not included:

- `Version <v>` commits (only a project that publishes a plugin's dev versions) and `Merge …` subjects (commitlint skips them).
- A rule checked only in CI and not by commitlint: agents follow values 2 and 3; trickster's own subjects stay plain.
- GitLab and other hosts' template folders.

## Design probe

Uncovered: a title check with its own length limit → Not included.
General form: `commit-words.js` is the one place that decides a commit's form.
Wins: commitlint projects work at once; later commit writers call one function.
Cost: one hook run per own commit (not timed); no CI time.
Changeability: a new form is one branch in `commit-words.js`.
Loop: none: no state is opened.

## Rollout

- Pin window: no config or state change, no migration. An older pinned copy does not read the body line: its gate refuses until the update.
- Undo: revert the part's PR.

## Contract

| Kind | Text |
| --- | --- |
| changed, gate | a `Tests first:` line anywhere in the message counts |
| added, flag | `story spec-ready --subject "<text>"` |
| changed, PR title | `<title> (<ref>)` for a conventional title |
| changed, saved cause | `not approved yet: lane <names>` |
| kept | `--grep "^Spec: …"` finds the line in the body too |
| removed | the step 19 notice |

## Test plan

Journey rule (`test/story/commit-rule.test.js`), in a repository whose `commit-msg` hook is a node script:
  1. `spec-ready --agreed` commits; with no hook the subject is today's.
  2. `test: x` with the body line counts for the gate, the card order and `codex collect`; without the line it does not.
  3. Refused: both forms → the spec is unchanged, the hook's line and `--subject` are named; `--subject` passes.
  4. An old `Tests first:` subject passes; the body line after a code commit does not.
  5. Ship: `feat: x` → `feat: x (a-1)`; the story is read back from that title.

Journey first-hour (`test/story/first-hour.test.js`):
  1. A check with an unapproved lane → no retro entry, no story, cause "not approved yet"; a red approved lane still records.
  2. `update` with no stories → no story notice; with stories that change → the notice.
  3. Audit: each template place is no plan file; `TODO.md` still is.

Rules (unit tests, `test/unit/commit-words.test.js`): no rule; hook refuses; commitlint config without hook; 100 characters.

One real run before done: the made-up shop with its hook, from spec agreed to an opened PR.

Test files: `test/story/commit-rule.test.js`, `test/story/first-hour.test.js`, `test/unit/commit-words.test.js`

## Open questions

None.

## Status

24-12: drafted. Nothing built or tried; the critic has not read it.
