<!-- template: spec v4 -->
# First hour: setup and the first commands say only what is true (#1326)

Feature: first hour
Goal: what a new user sees in the first hour is true, and the setup pull request is green.
Who: a friend with their own project; every agent that works there.
Flow: setup, its pull request runs its own lanes and is green, first push, first check, first status: each line says what is so.
Who can do what: as today. `--no-verify` stays refused.
Created / changed: `trickster-ci-steps-1307.yml`, `scripts/lib/claude-home.js`.
Ends / cleanup: none.
Settings: none. Notifications: none.
Reuse: `scripts/lib/runs.js:recordRed`; `scripts/install/ci-workflow.js:historical`. New: `scripts/lib/claude-home.js` (several copies of the path today).
Not included: GitLab and other hosts' template folders; a failed plan still starts Windows: a skipped check could pass it.

Came out of the release trial's spec `trial-finds.md` (#1307, its part B); files, callers, causes and old tests: `trial-finds-data.md`, rows of part B. The numbers of values and build items are kept.

## Build items

9. An unapproved lane is no failure and no problem: not in the saved cause's failed lanes, and `appendRun` calls no `recordRed` when the reason is `unapproved`, in check and ship; the row keeps `red` with that reason, exit 1. `ctx.cause.reason` is value 10's line, its red list empty. A new session story's details: "Problems of one session that belong to no story; the retro closes them."
10. A template is never a plan file; a state step's notice prints only when `stories.json` changed; step 19 loses its notice.
11. The setup PR checks itself (value 13). The old steps file stays as `trickster-ci-steps-1307.yml`; `historical` renders its five templates and today's parallel one with it, today's last; only `generate` uses the new steps.
12. First-hour commands: `first-push` pushes the base with `-u`; `settings` without a config says so in one line; `defaultBase` asks `origin/HEAD` first; `claudeHome({ env, home })` = `CLAUDE_CONFIG_DIR`, else `<home>/.claude`, replaces the path in `plugin-update.js` (both places), `claude-tools.js`, `analyse.js:installedTools` and `checks/setup.js:41` (`rtk.js` and `rtk-step.js` keep their second, home read); the main conversation gets through `audit --stories` (`takeover/plan.js:144` asks a call log that never holds audit calls), an agent does not.

## Use cases

- A new user wants the audit to leave templates alone → Spec value 11
- A new user wants update and check to say only what is true → Spec value 12
- A new user wants a green setup PR → Spec value 13

## User journeys

First and daily: 1. setup with GitHub checks 2. setup PR green 3. first check 4. status → test: ci, first-hour
Failure and recovery: 1. a branch without a config 2. one line says so → test: first-hour
Another person or machine: 1. Claude's folder stands elsewhere 2. trickster finds it → test: first-hour
Leaving and off: none: this story stores nothing a user could switch off

## Parts

| Part | One concern | Build items |
| --- | --- | --- |
| B | the first hour says nothing false | 4 |

## Spec values

10. An unapproved lane is "not approved yet", never "failed".
11. Never a plan file, in root, `docs/` or `.github/`: `pull_request_template`, `issue_template` and the folders of those names.
12. A clone without stories gets no story notice.
13. The setup PR uses its own config only when neither its base commit nor the default branch has one. It runs every lane on Linux. After that only the base picks the version.
14. After `first-push`, `git pull` works. A branch without a config says so. trickster finds Claude's folder where `CLAUDE_CONFIG_DIR` puts it.

## Touches

**Files and callers**: `trial-finds-data.md`, items 9 to 12; also `scripts/story/call-log.js` (`audit --stories` is logged), `scripts/lib/config-base.js` (the no-config error is marked), new test file `test/story/first-hour.test.js`.
**Gone or changed**: gone `the plan is the open batch of at most 3 features` (B)
**Old tests**: 

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/unit/check-github.test.js` | update | its Part B assertions | B |

**Lanes**: unit, story, install
**Build items**: 4
**In flight**: #1307 (merged first), #1317 (`skills/setup/SKILL.md` only)

## Alternatives and non-goals

- The setup PR picks its own version only while neither base nor default branch has a config; after that only the base picks it.

## Design probe

Uncovered: none known.
General form: one reader of Claude's folder.
Wins: a green first pull request.
Cost: none measured.
Changeability: one file each.
Loop: a red setup PR opens it, the trial closes it.

## Rollout

- The setup PR is green only with a tag that holds item 11.
- `update --workflow` brings the new workflow; an old file keeps working, as its base has a config.
- Undo: revert the PR.

## Contract

| Kind | Text |
| --- | --- |
| changed, saved cause | `not approved yet: lane <names>` |
| added, `settings` | `no trickster.config.json on this branch: switch to <base>, or run /trickster:setup` |
| changed, workflow | the fetch step |

## Test plan

Journey first-hour (`test/story/first-hour.test.js`):
  1. Unapproved lane → no retro story, cause "not approved yet"; a red approved lane still records.
  2. `update` without stories → no notice.
  3. Audit: each template place is no plan file; `TODO.md` still is.
  4. `first-push` sets the base's upstream; `settings` without a config prints one line; `origin/HEAD` beats `init.defaultBranch`; a plugin recorded under `CLAUDE_CONFIG_DIR` is found; `audit --stories` passes for the main conversation, not for an agent.

Journey ci (`test/install/ci-route-setup.test.js`):
  1. Fetch script: base and default without config → the PR's; base with one → the base's; unknown base → fails.
  2. Refused: a side branch without a config while the default has one.
  3. `check --plan` on such a base → every lane; the older workflow text is still recognised.

Real run: the last trial, a fresh repository: setup, a green setup PR.

Test files: `test/story/first-hour.test.js`, `test/install/ci-route-setup.test.js`

## Critique

Read twice as part of #1307; every finding on part B is taken there.

Critic: spec-reviewer 24-12 at 189a55cb, 6 findings

- The `chore:` words and the title forms were not exact → taken, values 7 and 9 (user's yes).
- New steps would make older workflow files unknown → taken, build item 11.
- The card order judged code differently from the gate → taken, build item 5.
- Refusal, commitlint, `--subject` and draft cases were open → taken, build items 6 and 7, value 9 (user's yes).
- `unapproved` still reached the retro through ship → taken, build item 9.
- The one reader's places and the settings line were open → taken, build item 12, Contract.
Owner: recommended answers, unattended 24-12, values b238939a, main 511bb21ec

## Status

25-12: agreed as part of #1307; tests first: 7940d2d3; build items 9 to 12 built, the real run (last trial) is open. Journey ci is in `test/install/ci-route-setup-pr.test.js` (the named file is at the line limit).
