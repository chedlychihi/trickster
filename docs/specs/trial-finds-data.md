<!-- template: spec -->
# Trial finds: causes and ways

Belongs to `trial-finds.md`.

## Root causes

| Find | Cause (trial project, code) |
| --- | --- |
| 1 commit rule | The label `Tests first:` is read from the subject only (`scripts/checks/feature-tests.js`, `scripts/story/cards.js`, `scripts/codex/collect.js`). trickster's own subjects have one fixed form. scripts/ship/ship.js puts `a-12:` before every title. |
| 2 template | `scripts/takeover/survey.js:fileParts`: any `.md` with an open box is a plan file. |
| 3 notices | `scripts/install/update.js` prints a state step's notice whether or not the step changed anything; a fresh clone runs every step. |
| 4 "failed" | scripts/lanes/check.js hands an unapproved lane to the saved cause as a red lane. |
| 5 retro story | The first check, unapproved → `recordRed` files `red-check` → no story on the branch → scripts/story/retro-log.js makes "[Retro] Session problems" with empty details → drift "no description". Read in the trial's `stories.json` and `runs.jsonl`. |
| 6 `.claude/rules` | Covered by #1298 part C: its audit lists and reads them. Left out here. |
| 7 red setup PR | With checks on GitHub the base has no config yet: the fetch step (`scripts/install/trickster-ci-steps.yml`) and `scripts/lanes/plan-line.js` (`loadBaseConfig`) both stop. Seen: bike-shop-trial PR 1, run 51639330499 (fetch step). |
| 8 merge without review | `scripts/ship/review-refusal.js:reviews` asks for the card-reviewer only with an older verdict (`reviewed`), a short or steering text (`readers`) or carried code. A first normal change is asked nothing. A code PR without a story passes too. Read in code; seen in the trial (story 1 merged, no verdict). |
| 9 pull after first push | `scripts/install/first-push.js` pushes without an upstream: `git pull` on the base says there is no tracking information. |
| 10 branch without a config | `trickster settings` prints a raw ENOENT (`scripts/lib/settings.js:teamOf`). `doctor --setup` guesses `master`: `repo-state.js:defaultBase` asks git's `init.defaultBranch`, not origin's default. |
| 11 moved plugin not seen | `plugin-update.js`, `scripts/claude-tools.js` and `analyse.js` read `~/.claude` and ignore `CLAUDE_CONFIG_DIR`: `update --latest` ends with `FAIL no install record`. |

## Ways weighed

| Find 8 | Verdict |
| --- | --- |
| Where review is not `none`, drop the `reviewed` and `readers` condition | **picked**: one rule in the one place every merge passes |
| Ask an `approved` fact for every merge | lost: a second rule beside the roles, and `none` needs an exception |
| GitHub's required review | lost: a one-person project cannot approve its own PR |
| ship starts the reviewer itself | lost: stops no merge |

| Find 1 | Verdict |
| --- | --- |
| Gate also reads `type: tests first` | lost: conventional rules only |
| Drop the label; fact and files decide | lost: any earlier test change would count, and Light mode records that fact itself |
| A config key, or parsing the project's rule | lost: a question at setup, or a parser for every tool |
| A git trailer with its own key | lost: a second word to learn and check |
| The same words on any message line | **picked**: one regular expression, any subject rule |

| Find 7 | Verdict |
| --- | --- |
| Base and default branch without a config: read the PR's own | **picked**: only the first PR, and the workflow text stays one file |
| Newest tag, default config | lost: a stable tag may not read a dev project's config |
| Green, nothing run | lost: the first PR would check nothing |
| Commit the workflow in a second PR | lost: one more step for a new user |

## Files and callers

| File | Change | Callers |
| --- | --- | --- |
| `scripts/ship/review-refusal.js`, `scripts/ship/accept.js` | items 1-4 | `merge.js:ready` (merge, `--auto`, Away), trains |
| `scripts/story/steps-plan.js`, `scripts/story/next.js`, scripts/ship/ship.js | the same line | `trickster next`, session start, ship's end |
| `scripts/checks/feature-tests.js`, `scripts/story/fact-check.js` | item 5 | gate, hooks, `tool-facts.js`, `collect.js` |
| `scripts/story/cards.js`, scripts/story/cli-cards.js | `testsFirst`, `commitsOf`, log format, refusal | `story card review` |
| `scripts/codex/collect.js`, `scripts/codex/partial.js` | items 5, 6 | `codex collect` |
| `scripts/lib/commit-words.js` (new), `scripts/story/spec-agree.js`, `scripts/story/shared-branch.js`, `scripts/install/fresh-repo.js`, `scripts/lib/traps.js` | item 6 | spec-ready, setup, `traps flush` |
| `scripts/story/clone.js`, scripts/ship/ship.js, `scripts/ship/auto-ship.js`, `scripts/lanes/check-github-rules.js`, scripts/story/cli.js | item 7 | ship, draft, `restore.js`, `watcher.js`, `ship/story.js` |
| `rules/feature-spec.md`, agents/builder.md, agents/test-writer.md, `skills/pr-format/SKILL.md`, `skills/hotfix/SKILL.md`, skills/feature-build/SKILL.md | item 8 | agents |
| scripts/lanes/check.js, `scripts/lib/runs.js`, scripts/story/retro-log.js | item 9 | check, ship, train |
| `scripts/takeover/survey.js`, `scripts/install/update.js`, `scripts/lib/migrations.js` | item 10 | audit, update |
| `scripts/install/trickster-ci-steps.yml`, `trickster-ci-steps-1307.yml` (new), `scripts/install/ci-workflow.js`, `scripts/ship/ci-workflow.js`, `scripts/lanes/plan-line.js` | item 11 | setup, update, CI, `ci-file.js:generatedFor` |
| `scripts/install/first-push.js`, `scripts/lib/settings.js`, `scripts/install/repo-state.js`, `scripts/lib/claude-home.js` (new), `scripts/install/plugin-update.js`, `scripts/claude-tools.js`, `scripts/install/analyse.js`, `scripts/checks/setup.js` (line 41) `scripts/takeover/plan.js` | item 12 | first-push, settings, setup, doctor, `update --latest` |

## In flight

| File | Also named by |
| --- | --- |
| agents/builder.md | #689, #1298, #1304 |
| agents/test-writer.md | #689, #1298 |
| scripts/ship/ship.js, scripts/story/cli.js, scripts/story/cli-cards.js, scripts/story/retro-log.js, skills/feature-build/SKILL.md | #689 |
| scripts/lanes/check.js | #1300 |

## Old tests

| Test file | Do | What, or into which test | Part |
| --- | --- | --- | --- |
| `test/merge/first-review.test.js` | keep | new in this story, holds the new words | C |
| `test/unit/short-path.test.js` | keep | readers rule unchanged | C |
| `test/merge/gates-read-profile.test.js` | update | the guard at line 107 | C |
| `test/helpers/merge-gate.js` | update | the fixture's config sets `review: "none"` unless a test asks for a review | C |
| `test/merge/design-gate.test.js` | update | its "words only, no verdict" merge now needs an approval or `review: none` | C |
| `test/story/fact-recording.test.js` | update | new refusal words, where asserted | A |
| `test/story/phase4-tests-first.test.js` | keep | | A |
| `test/unit/check-github.test.js` | update | the draft's title, value 9 | A |
| `test/unit/check-github.test.js` | update | its Part B assertions | B |
| `test/helpers/legacy-phase3-1.js` | keep | its `commitsOf` input follows the log format if it builds one | A |
| `test/helpers/ship.js` | update | the fixture's config sets `review: "none"` unless a test asks; `merge-gate.js` inherits it | C |
| `test/helpers/secured.js` | update | a risky change records the card-reviewer's approval beside the security-reviewer's | C |
| `test/helpers/import.js` | update | `review: "none"`: the test is about the import | C |
| `test/unit/ci-systems-journey.test.js` | update | its strict profile asks no review: the test is about the CI systems, and its PR has no story | C |
| `test/unit/review-approval-head.test.js` | update | the strict PR records the card approval too; the forced accept names its commit | C |
| `test/unit/approval-carry-verdicts.test.js`, `test/unit/approval-open-changes.test.js` | update | the forced accept names its commit (item 4) | C |

Run on GitHub with the new rule (24-12): the merge, ship, unit and story lanes; every red came from the fixtures and accepts above.

## Spec values

In `trial-finds.md`.

## Test plan

In `trial-finds.md`; the old tests are above.

## Status

Part C: see `trial-finds.md`.
