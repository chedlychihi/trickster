<!-- template: spec v4 -->
# A new project is never stuck: merge without lanes, updates that finish, switches that work (#1193)

Goal: where a project gets stuck today, trickster finishes the job, or names the step that solves it.
Feedback: GitHub 531, 557 (3, 4), 537, 486, 577. Screens, notifications, settings: none.
Reuse: `allLanes`, `DEFAULT_CHECK` (`scripts/lanes/`), `analyse(root).lanes`, `pullFirst`, `reset`, `ownFiles`, `prepareSettings`, `listTags` (`scripts/install/`), `pickUpdate`. New: `scripts/lanes/no-lanes.js`, none exists for "no lane at all".

## What was reproduced

On `fdd08889`, `gh` and `claude` faked.

| Typed | What came out | Root cause (on that commit) |
|---|---|---|
| `check`, `--light`, `--all`, `ship`, `"lanes": []` | **exit 0, a green "local checks" status**; only `--no-post` is red | `lanes/check.js` |
| `merge 1` after that | **merged; "Merge gate green: ;", nothing was run** | `ship/merge-gate.js` |
| `update --from-chat`, clean checkout, committed settings without trickster's rules | plugin new, project old, exit 1: "uncommitted files …: .claude/settings.json", on every retry; also with a changed `notes.txt` | `plugin-update.js` writes the file, `pull-first.js` refuses it |
| the same with the user's own line in the settings | **the line is gone** | dev channel: `git checkout --` |
| `update --from-chat 420`, 421 comes out meanwhile | plugin 421, project 419, exit 1 | only the exact version counts |
| the plugin did not move and the new install fails | no plugin left; two commands to type | it removes first |
| `switch`, `profile`, `check --plan`; base `dev`, default `main` without a config | exit 1, "refs/remotes/origin/main has no trickster.config.json" | `lib/config-base.js`: only origin/HEAD is read |

## Use cases
- Checks or ships without a lane → Spec value 1
- Merges without a lane, or with only an own local check → Spec value 2
- Adds the first lane by PR → Spec value 3
- Sets up a project without tests, or with documents only → Spec value 4
- Updates with own unsaved work → Spec value 5
- Updates with trickster's settings lines not committed → Spec value 6
- Updates while a newer version, or a new major, is out → Spec value 7
- Updates and the plugin must be installed again → Spec value 8
- Turns on auto-merge or picks a profile before the first release → Spec value 9

## User journeys
First and daily:
- 1. `ship` without lanes 2. red, with the lane to add 3. a PR adds it, the user replies "approve lanes" 4. `merge` runs it and merges → test: no-lanes
- 1. `update --from-chat` on a clean checkout 2. plugin and project end on one version → test: update-finishes
- 1. base `dev`, no config on `main` 2. `switch autoMerge on` works → test: config-base-fallback
Failure and recovery:
- 1. `update` with unsaved work 2. refused before the plugin moves 3. commit, again, done → test: update-finishes
Another person or machine:
- 1. another clone pushed its settings and a newer version 2. the update here pulls both and ends on one version → test: update-finishes
Leaving and off: none: no new state, setting or switch; a project with lanes sees no change

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | No lane is never green, and the way out works | 4 |
| B | An update ends with plugin and project on one version, or changes nothing | 4 |
| C | The base config is found | 1 |

## Spec values

**Part A**
1. **A check without a lane is red.** With no lane at all, extension lanes included, and no own `prGate.localCheck`: `check`, `--light`, `--all`, `--no-post`, `--plan` and `ship` exit not 0, post no status and print one line. It names the project's own test command when setup would find one.
   - Example: `no lane in trickster.config.json, so nothing tests this project and no merge can pass. Found a test command: add "lanes": [{"name":"unit","command":"npm test","files":["**"]}] in a PR; that PR is proven by its own lane once the user replies "approve lanes"`
   - Nothing found: the same with `"command":"<your test, build or lint command>"`, then the one example for documents: `only documents? This command finds merge conflict markers left in a file: git -c core.whitespace=-blank-at-eol,-blank-at-eof,-space-before-tab diff --check 4b825dc642cb6eb9a060e54bf8d69288fbee4904 HEAD` (only git needed; a heading underlined with exactly seven `=` is flagged too).
   - A docs-only change is red too. On the GitHub route `ship` still opens the PR; its run is red with this line.
2. **A merge without a lane is refused with the same line.** Also over an old green status; the train uses the same gate.
   - Example: `Merge gate: no lane in trickster.config.json, …`. Without a status: today's line, then `The base has no lane in …`.
   - Only an own `prGate.localCheck` and no lane: the gate runs that command as its lane `local-check`, with the approval it has today. Example: `Merge gate green: local-check`. Not approved, or red: refused.
3. **The PR that adds the first lane is proven by that lane.** Only while the base has neither a lane nor an own local check, the gate runs the PR head's own lanes with the head's `env.pass` (an approval counts for both together). Everything else stays the base's.
   - Example: the base has `[]`, the PR adds `unit`: `Merge gate green: unit`.
   - Not approved in this clone: refused as today, but "approve from this PR's checkout". It stays a config change: security review, no automatic merge.
4. **It is said early.** Setup's summary (step 3) asks for the command when it found none, with value 1's example for documents; the answer is written as the first lane. `doctor` prints `warning: no lane in …`, and `doctor --setup`, the last step of setup, `warn no lane in …`; neither changes the exit code.

**Part B**
5. **The update checks first, and pulls last.** Before any `claude` call: the checks of `pullFirst` (fetch, unsaved files, a diverged branch, a merge in progress) and the tags (value 7). Nothing is pulled, reset or written there: the pull stays in the last step, so a newer config never meets an old copy.
   - Example: `trickster update: uncommitted files in the main checkout: notes.txt; commit or stash them, then run trickster update. The plugin was not touched`, exit 1.
   - Also for `--latest` and after a merge. Tags not readable: `trickster's repository cannot be read (<reason>). The plugin was not touched`, exit 1; `--latest` keeps its skip line.
6. **`.claude/settings.json`: trickster's lines never block, the user's never go.**
   - A changed file is trickster's own when HEAD's text and the file's text become equal once trickster's marketplace, plugin entry and allow, ask and deny rules are put into both (lists compared without order). Leftovers of older versions count too. Any other difference is the user's, a removed allow rule of trickster's too: named.
   - Before the pull such a file is saved with the existing `reset()` (diff backup) and put back to HEAD; after it the update writes the rules again, with `--auto` too when they were there. So settings another clone pushed never stop the pull.
   - After the `claude` calls the file gets back the bytes it had before them, instead of `git checkout`; the same for a worktree's file.
7. **A newer version is taken; a new major never without its own yes.** The plugin follows a branch. A version counts as landed by its number, channel and direction.
   - Stable: only a release is newer; a dev version registers the marketplace again (value 8).
   - A version older than the clone's: refused before any `claude` call, naming `trickster update --rollback`.
   - A higher major than the version asked for is out: stop before any `claude` call, `trickster 1.0.0 is out and is a new major: the plugin would move to it. On your yes: /trickster:update --from-chat 1.0.0. The plugin was not touched`, exit 1. Stable looks at releases only.
   - Session start (`--latest`) does the same: its `needs the owner` line, no `claude` call, exit 0, also when a version of today's major is newer. `pickUpdate` asks for a higher major on the dev channel too.
   - It lands on a newer one of the same major: `trickster 0.1.4-dev.421 came out during the update: taking it instead of 0.1.4-dev.420`. No re-install for it.
   - On dev it lands on a release of the same major: taken too, its own line: `trickster 0.1.4 is a release and newer than 0.1.4-dev.420: taking it; the next dev version follows as usual`.
   - A new major that came out after the tags were read: the first line, but `The plugin is on it already, this project stays on <version>`, exit 1, no re-install.
   - After a merge and at session start the line names the version that landed.
8. **The way back is on the screen before anything is removed.** Before `marketplace remove`: `If this stops halfway, run these two in <main>:` and today's two commands.
   - The add or the install fails: both are tried once more. Then `the plugin is not installed now: run the two commands above`, exit 1; the settings files come back as today.
   - A `remove` that fails because this scope never declared the marketplace: `skip`, not `FAIL`.

**Part C**
9. **The base config is found.** Refs in this order: origin/HEAD when it names base or live (as today), then base, then live. A ref without the file is passed over.
   - No ref has it: today's error, naming the first ref. A ref whose file cannot be read or parsed still stops.

## Touches
**Files and callers**:
- A: new `scripts/lanes/no-lanes.js`; `scripts/lanes/check.js` (`runCheck`; caller `ship.js`); `scripts/lanes/plan-line.js`; `scripts/ship/proof.js` (`localChecks`); `scripts/ship/merge-gate.js` (`runGate`; callers: merge, both trains, `dev-release.js`); `scripts/checks/doctor.js` (`laneNotes`); `scripts/checks/setup.js`; `skills/setup/SKILL.md` step 3; `scripts/audit/budget-runs.js`
- B: `scripts/install/plugin-update.js` (caller `latest.js`), `scripts/install/pull-first.js` (caller `update.js`), `scripts/install/own-writes.js` (callers `pull-first.js`, `latest.js`), `scripts/install/plugin-settings.js`, `scripts/install/update.js`, `scripts/install/latest.js`, `scripts/lib/dev-version.js` (`pickUpdate`; caller `latest.js`)
- C: `scripts/lib/config-base.js`
- Texts: `docs/checks.md` (no lane), `skills/update/SKILL.md` step 3, new `docs/changes/1193-never-stuck.md`

**Old tests**:
- `test/helpers/import.js` (`openImportedPr`): a lane on the base, approved; `dev-pin-rewrite.test.js`: the refusal names `--rollback`, `--from-chat` starts on `PIN`
- `test/install/dev-pin.test.js` "a committed settings file git cannot restore stops …": it finishes, git is no longer asked
- `test/install/update-no-pr-session.test.js` "session start on stable takes the newest tag of the same major …": no 1.0.0 in its tags; "… never takes a new major": a 0.1.4 beside it
- `test/install/setup-install-part2.test.js`, `setup-install-review.test.js`, `slim-package.test.js`: `TRICKSTER_SOURCE` names a local repository (the tags are read)
- `test/unit/budgets.test.js` "the ceilings in git": its sample project (`scripts/audit/budget-runs.js`) has no lane; the builder gives it an approved one and measures again

**Lanes**: ship, merge, install, lib, unit, story, codex, docs
**Build items**: 9
**Route**: risky (merge gate, permission rules): security-reviewer too.
**In flight**: #1189 (`scripts/audit/budget-runs.js`) goes first; #1191 (`scripts/checks/doctor.js`, `docs/checks.md`, other parts) after this story

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Write plugin records back | the cache is deleted with them |
| Pull before the plugin moves | a newer config with the old copy blocks commits and pushes |
| A Markdown linter as the example for documents | its default rules turn most documents red |

Not included:
- a new test command offered to a project that has lanes (531); the session-start newer-tag line (486)
- refusing unsaved work on a non-base branch
- keeping a settings edit saved while the `claude` calls run: the old bytes overwrite it

## Design probe
Uncovered: a project that wants no tests → Spec value 1 (a build or lint command is a lane).
General form: fail closed, name the way out, check before the first change.
Wins: a merge gate hole closes.
Cost: one more fetch and tag read per update.
Changeability: the "no lane" rule and text are one file.

## Rollout
No format change, no migration. Someone stuck now is freed by the next update.

## Contract
| Item | Change |
|---|---|
| exit code and status of `check` and `ship` without lanes | 0 and green → 1 (ship: 4) and none |
| `could not drop the claude CLI's edits …` | gone |
| `the plugin is not registered; run these two …` | value 8's two lines; the commands kept |
| `pickUpdate("dev", …)` | a higher major moves from `auto` to `ask` |

## Test plan
Journey no-lanes (`test/merge/no-lanes.test.js`), a real `trickster` run, fake `gh`:
  1. `check`, `--light`, `--all`, `--no-post`, `--plan`, `ship` without lanes → exit not 0, no status posted, the lane in the line; a docs-only change too
  2. Refused: `merge` with an old green status → not merged, the line; the train the same
  3. A PR adds the first lane and an `env.pass` name: not approved → refused, "this PR's checkout"; approved with that name → the lane ran and it merged; the lane red → refused
  4. Only an own `prGate.localCheck`: the gate runs it → merged; not approved or red → refused; a PR adding a lane then → the base's local check runs
  5. `doctor`, `doctor --setup` without a lane → the line, exit code as before
Journey update-finishes (`test/install/update-finishes.test.js`), fake `claude` whose `remove` also drops the record:
  1. Clean checkout, settings without trickster's rules → exit 0, both on the new version
  2. Refused: `notes.txt` changed; the user's own settings line; a diverged branch; tags not readable → no `claude` call, every byte as before
  3. Settings left by an older version (some of today's rules, other order) → not a blocker, with a diff backup
  4. Another clone pushed other settings and a newer config → pulled in the last step, the rules written again, also with `--auto`; the plugin step fails → HEAD not moved
  5. On another branch, and in a worktree with a stale record: the user's settings line is still there
  6. A newer dev version lands at the update, or at the install → taken, named, both on it; a dev project lands on a release → taken, its own line
  7. A higher major is out → no `claude` call, at `--from-chat` (exit 1) and `--latest` (exit 0), on both channels; it comes out meanwhile → exit 1, no re-install; asked for by name → taken
  8. The two commands are printed before `remove`; install fails once → second try, exit 0; twice → exit 1
  9. After a merge and at session start: the line names the version that landed
Journey config-base-fallback (`test/unit/config-base-fallback.test.js`):
  1. origin/HEAD is live without a config, base has one → `switch autoMerge on`, `profile standard`, `check --plan` work
  2. A broken config on origin/HEAD → error, no fallback
Rules: the documents example is red on a conflict marker, green without
Test files: `test/merge/no-lanes.test.js`, `test/install/update-finishes.test.js`, `test/unit/config-base-fallback.test.js`

## Critique
Critic: spec-reviewer 23-12 at fc7bed68, 7 findings, all taken
- 1: the gate runs nothing with only an own local check → Spec value 2
- 2: the first lane's approval needs the head's `env.pass` → Spec value 3
- 3: an early pull leaves a newer config with the old copy → Spec value 5
- 4: a higher major must stop before `claude`, session start too; a release is not a major → Spec value 7
- 5: own settings lines stop the pull once another clone pushed → Spec value 6
- 6: the recovery commands come too late → Spec value 8
- 7: setup never asks for the lane; no example for documents → Spec values 1 and 4
Owner: recommended answers, unattended 23-12, values 68316cda, main fdd08889a

## Status
Critic's findings and the user's two answers in, 23-12. Answers: no lane stops the merge and names the step, setup asks, documents get one example check; a newer version is taken and named, a new major never without its own yes.
Decided unattended (each the recommended answer):
1. A full `check` or `ship` without lanes turns red, also for projects that merge that way today.
2. The PR that adds the first lane is proven by its own lane; an own `prGate.localCheck` counts as a test.
3. origin/HEAD stays first; a ref without a config is passed over.
4. The overwritten settings line of the user (found while reproducing, in no report) is fixed here: same lines of code.
5. While a new major is out, versions of today's major wait too: the plugin follows a branch and would land on the major.
6. A dev project takes a release of the same major, and asks before a higher one.

Not reproduced, left out: 531 "every merge is refused" (only until a full `check` ran); 486, the record lost on the normal path; 537, leftovers of `trickster update` itself (it restores its backup).
Can still fail: the real `claude` may treat its records differently than the fake. One real update in a throwaway project before the release, on the user's yes. Setup's question is text: read, not tested.
Tests left out, they pass today: an extension lane alone; the base's lane against a PR's changed one; both refs with a config; no ref with one.

Open: if the measured check passes a ceiling of `.trickster-baselines/budgets.json`, raising it needs the user's yes.
Tests first: the commit after 89948ccc, red on today's code and green on a throwaway build of all values. Not tested: `skip` for a `remove` whose scope never declared the marketplace (the real `claude`'s words are not known here), setup's question.
Built 23-12: all nine values, plus one case met that day (an update refused its own `sparsePaths` line, value 6). `noLanes` sits in `scripts/lanes/unapproved.js` (the `check.modules` budget).
