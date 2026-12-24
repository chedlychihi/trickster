<!-- template: spec v4 -->
# Release trial finds: a review before merge, a commit rule, a true first hour (#1307)

Feature: trial finds
Goal: a merge has the review its profile promises; a project with a commit rule or title check can use the whole flow; the first hour says nothing false.
Who: a friend with their own project; every agent that works there.
Flow:
  1. `trickster merge` on a PR nobody reviewed → refused, naming `trickster next <id>`.
  2. An agent commits its failing tests in the project's subject form, plus `Tests first: <what>` in the body → the gate counts it.
  3. The setup PR runs its own lanes and is green.
Who can do what: a reviewer agent approves; who built does not review. `--no-verify` stays refused.
Settings: none new; the profile's `review` (`none`, `one`, `risky`). Notifications: none. No question at setup.
Reuse: `scripts/ship/review-refusal.js:reviews`; `scripts/checks/feature-tests.js:testsFirst`; `scripts/story/clone.js:prTitle`, `refIn`, `titleWithoutRef`; `scripts/lib/runs.js:recordRed`. New: `scripts/lib/commit-words.js` (none exists).
Threat model: a sloppy agent, and a PR that tries to pick the trickster version that judges it. Gap left: a project whose config lives on a branch that is not GitHub's default, while the default has none: a PR against a third branch without a config picks its own.

Causes, ways weighed, old tests: `trial-finds-data.md`.

## Build items

Order of the parts: C, A, B.

Part C, the review before merge (ships first):

1. `review-refusal.js`: where `review` is `one` or `risky`, the card-reviewer's approval at the head is asked for every PR, except a short steering text (security-reviewer alone, as today).
2. The same file, a PR without a story (value 2): the branch test of `bring-in.js`.
3. One line "who still has to approve this head", from the diff at the head as the gate reads it: the refusal (it names the reviewers itself), `trickster next <id>` (it prints it, also without a built fact or card) and ship's last line.
4. A forced accept counts only at its own commit, or with only the base merged in since (`accept.js:holds`); without a commit it does not count.

Part A, the commit rule:

5. One label test: a line starting `Tests first:` anywhere in the message. Used by feature-tests (both places), `Cards.testsFirst`, `collect.js:firstCommit`; `partial.js` counts `wip:` runs the same way. Log format `%x01%B%x02`, files only after `\x02`; no message: the subject. `fact-check` accepts any commit of `testsFirst(...).tests`. `Cards.testsFirst` takes the first labelled commit that touches a test file and refuses one that also touches code.
6. `commit-words.js`. Real commits (`spec-agree.js`, `traps.js`, `fresh-repo.js`): as today, if refused once more with `chore:`. Commits no hook sees (`collect.js`, `shared-branch.js`): ask `git hook run --ignore-missing commit-msg -- <absolute temp file>` in the main checkout, never in a job's clone or stage; an unknown command counts as no hook. `Co-Authored-By` stays the last paragraph. `spec-ready` takes `--subject`.
7. PR title with the ref at its end, for ship, auto-ship and the draft.
8. Texts: rule `feature-spec` holds the form; agents/builder.md, agents/test-writer.md, `pr-format`, `hotfix`, skills/feature-build/SKILL.md and the refusal in `cards.js` follow.

Part B, the first hour:

9. An unapproved lane is no failure and no problem: not in the saved cause's failed lanes, not in `recordRed`. A new session story gets one line of details.
10. A template is never a plan file; a state step's notice prints only when `stories.json` changed; step 19 loses its notice.
11. The setup PR checks itself (value 13). The older workflow text joins `ci-workflow.js:historical`.
12. First-hour commands: `first-push` pushes the base with `-u`; `settings` without a config says so in one line; `defaultBase` asks `origin/HEAD` first; one reader of `CLAUDE_CONFIG_DIR` for every `~/.claude` path.

## Use cases

- A friend wants nothing merged that nobody read → Spec value 1
- A user with open stories wants to know what to do → Spec value 4
- A friend with a commit rule wants the flow to work → Spec value 5
- A friend with a title check wants ship to pass it → Spec value 9
- A new user wants the audit to leave templates alone → Spec value 11
- A new user wants update and check to say only what is true → Spec value 12
- A new user wants a green setup PR → Spec value 13

## User journeys

First and daily:
- 1. a change is built 2. ship says who must approve 3. reviewer approves 4. merge → test: review
- 1. commit rule on 2. spec agreed 3. tests committed 4. code 5. ship → test: rule
- 1. setup with GitHub checks 2. setup PR green → test: ci
- 1. first update 2. first check 3. status → test: first-hour
Failure and recovery: 1. merge refused 2. `trickster next` 3. reviewer 4. merge → test: review
Another person or machine: 1. an old branch with `Tests first:` subjects 2. the gate still passes → test: rule
Leaving and off: 1. profile `review: none` 2. merges as today → test: review

## Parts

| Part | One concern | Build items |
| --- | --- | --- |
| C | a merge has the review the profile promises | 4 |
| A | trickster's words pass a project's rule | 4 |
| B | the first hour says nothing false | 4 |

## Spec values

Review before merge:

1. With `review` `one` or `risky`, a PR merges only with a reviewer's approval of its newest commit, or carried to it as today (clean base merge, version commit, changelog), from the first time on. Card, spec or story kind make no difference. `risky` keeps the security review on top. `none` stays as today.
2. A PR without a story, where `review` is not `none`, from this repository on a `branches.prefixes` branch, is refused. Any other without a story (fork, contributor, bot) merges by your plain `merge`, never `--auto`, and prints "nobody reviewed this".
3. A PR of only documents or specs needs it too. In Light mode the main conversation built, so an agent reviews.
4. Stories already open need one reviewer run; `trickster next <id>` names it. Your own accept stays a way through for one commit: `trickster story fact <id> approved --data '{"sha":"<commit>"}' --force "<why>"`. Nothing gets looser.

Commit rule:

5. A line starting `Tests first:` anywhere in the message counts. The rules on files and order do not change.
6. An agent writes the subject in the project's form. Refused with the body line too: it reports BLOCKED. Never `--no-verify`.
7. trickster's own commits keep today's words; a project that refuses them gets `chore: <words>` with the words in the body. A project is strict when its `commit-msg` hook refuses, or, for commits no hook sees, when it has a commitlint config and no hook.
8. Any other rule: `story spec-ready --subject "<text>"`.
9. A title `type: x` or `type(scope): x` with a lower-case type gets ` (a-12)` at its end; any other stays `a-12: x`. In a strict project (value 7, the same function), auto-ship and the draft use `chore: <title> (a-12)`.

First hour:

10. An unapproved lane is "not approved yet", never "failed".
11. Never a plan file, in root, `docs/` or `.github/`: `pull_request_template`, `issue_template` and the folders of those names.
12. A clone without stories gets no story notice.
13. The setup PR uses its own config only when neither its base commit nor the default branch has one. It runs every lane on Linux. After that only the base picks the version.
14. After `first-push`, `git pull` works. A branch without a config says so. trickster finds Claude's folder where `CLAUDE_CONFIG_DIR` puts it.

## Touches

Paths without code marks are also named by a running story.

**Files and callers**:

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
| `scripts/install/trickster-ci-steps.yml`, `ci-workflow.js`, `scripts/lanes/plan-line.js` | item 11 | setup, update, CI, `ci-file.js:generatedFor` |
| `scripts/install/first-push.js`, `scripts/lib/settings.js`, `scripts/install/repo-state.js`, `scripts/lib/claude-home.js` (new), `scripts/install/plugin-update.js`, `scripts/claude-tools.js`, `scripts/install/analyse.js`, `scripts/checks/setup.js` (line 41) and the other readers of the variable | item 12 | first-push, settings, setup, doctor, `update --latest` |

**Gone or changed**: changed `needs the card-reviewer's APPROVED at` (C); changed `branch needs a "Tests first:" commit` (A); changed `is not Tests first:` (A); gone `the plan is the open batch of at most 3 features` (B)

**Lanes**: merge, ship, unit, story, install and those the files select; each new test file joins its area lane.
**Build items**: 12
**In flight**:

| File | Also named by |
| --- | --- |
| agents/builder.md | #689, #1298, #1304 |
| agents/test-writer.md | #689, #1298 |
| scripts/ship/ship.js, scripts/story/cli.js, scripts/story/cli-cards.js, scripts/story/retro-log.js, skills/feature-build/SKILL.md | #689 |
| scripts/lanes/check.js | #1300 |

## Alternatives and non-goals

Not included:

- A person can still press the merge button on GitHub.
- #1229 (fewer reviewers when the change cannot be read; approval before GitHub is green): not settled here, stays.
- Who may write a forced accept: unchanged.
- `Version <v>` and `Merge …` subjects.
- A commit rule checked only in CI: trickster's real commits stay plain there.
- GitLab and other hosts' template folders.
- A failed plan still starts Windows: a skipped check could pass it.

## Design probe

Uncovered: a title length limit → Not included.
General form: one place says who must approve; `commit-words.js` decides a commit's form.
Wins: the profile's promise holds in every project; commitlint projects work.
Cost: one reviewer run for each PR that had none; one hook run per own commit (not timed).
Changeability: a new reader is one line in `review-refusal.js`.
Loop: a refused merge opens it, the verdict closes it, `trickster next` shows it until then.

## Rollout

- Part C has no migration: from the update on, an open PR without an approval is refused, and a forced accept without a commit no longer counts.
- An older pinned copy refuses the body line until it is updated.
- The setup PR is green only with a tag that holds item 11: a stable-channel project stays red until a stable release.
- `update --workflow` brings the new workflow; an old file keeps working, as its base has a config.
- Undo: revert the part's PR.

## Contract

| Kind | Text |
| --- | --- |
| changed, merge refusal | `PR #<n>: #<id> needs the card-reviewer's APPROVED at <sha>: trickster next <id>` |
| added, merge refusal | value 2, with today's `trickster story add` line |
| added, merge output | `nobody reviewed this` |
| changed, forced accept | counts at its commit only (item 4) |
| changed, gate | a `Tests first:` line anywhere in the message counts |
| added, flag | `story spec-ready --subject "<text>"` |
| changed, saved cause | `not approved yet: lane <names>` |
| changed, workflow | the fetch step |

## Test plan

Journey review (`test/merge/first-review.test.js`):
  1. Review `one`, no card, no spec, no verdict → refused, naming `next`; `next` and ship name the card-reviewer.
  2. An approval at the head merges; an older one with a code change after it is refused; with only a base merge after it, it passes.
  3. Without a story: a prefix branch of this repository is refused; a fork, contributor or bot merges with the line, and `--auto` refuses it. A long documents-only PR without a verdict is refused.
  4. `none` merges with no verdict; the owner's accept at the head merges, an older or commitless one does not; a train and `--auto` refuse as merge does.
  5. Normal route, a risky file → both roles in the refusal, `next` and ship.

Journey rule (`test/story/commit-rule.test.js`), with a `commit-msg` hook that is a node script:
  1. `spec-ready --agreed` commits; with no hook the subject is today's.
  2. `test: x` with the line in a body of several lines counts for the gate, card order and collect.
  3. Refused: both forms → spec unchanged, hook's line and `--subject` named.
  4. An old subject passes; the line after code does not; a labelled commit with code is refused by card order; fact-check takes a later qualifying commit.
  5. `feat: x` → `feat: x (a-1)`, read back; `Fix: x` keeps the front ref; auto-ship in a strict project.

Journey first-hour (`test/story/first-hour.test.js`):
  1. Unapproved lane → no retro story, cause "not approved yet"; a red approved lane still records.
  2. `update` without stories → no notice.
  3. Audit: each template place is no plan file; `TODO.md` still is.
  4. `first-push` sets the base's upstream; `settings` without a config prints one line; `origin/HEAD` beats `init.defaultBranch`; a plugin recorded under `CLAUDE_CONFIG_DIR` is found.

Journey ci (`test/install/ci-route-setup.test.js`):
  1. Fetch script: base and default without config → the PR's; base with one → the base's; unknown base → fails.
  2. Refused: a side branch without a config while the default has one.
  3. `check --plan` on such a base → every lane; the older workflow text is still recognised.

Rules (unit tests, `test/unit/commit-words.test.js`): no hook; hook refuses; commitlint without hook; `git hook` unknown; `Co-Authored-By` last; 100 characters.

Real runs before done: last, on a fresh repository with the commit hook: setup, a green setup PR, a merge refused without review, then merged.

Test files: `test/merge/first-review.test.js`, `test/story/commit-rule.test.js`, `test/story/first-hour.test.js`, `test/unit/commit-words.test.js`, `test/install/ci-route-setup.test.js`

## Open questions

1. A story-less PR of a fork, contributor or bot: merged with a line, or refused? Recommended: merged (value 2).
2. A PR of only documents or specs: one review too, or free? Recommended: one review (value 3).

## Critique

- A side branch without a config let a PR pick its version → taken, value 13, Threat model, test ci 2.
- The new Windows condition could let a failed plan pass as skipped → taken, dropped.
- The hook was asked in a job's clone → taken, build item 6.
- A probe where trickster really commits → taken, build item 6: commit, then once more.
- Fact and card order disagree with the new label → taken, build item 5, test rule 4.
- The log format broke on a body of several lines → taken, build item 5, test rule 2.
- A title ending in a ref was read too widely; auto-ship and draft missed → taken, value 9, Touches.
- Texts and the fresh-repository run were missing → taken, build item 8, Test plan.

Critic: spec-reviewer 24-12 at 470b723e, 5 findings

- Every PR without a story was refused, forks and bots too → taken, value 2, test review 3.
- An owner's accept counted at any later commit → taken, value 4, build item 4.
- "Exactly the newest commit" dropped today's carried approvals → taken, value 1, test review 2.
- The shared line could name other reviewers than the gate → taken, build item 3, test review 5.
- The old tests to change were not named → taken, `trial-finds-data.md`.
Owner: agreed 24-12, values 3984adcc, main a400772fb

## Status

24-12: parts A and B read by the critic and corrected; part C and finds 9 to 11 read and corrected. Nothing built or tried.
