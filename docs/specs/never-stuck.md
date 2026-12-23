<!-- template: spec v4 -->
# A new project is never stuck: merge without lanes, updates that finish, switches that work (#1193)

Goal: where a project gets stuck today, trickster finishes the job, or says why it stops and which step solves it.
Use case: a user sets up a project without tests, updates trickster, or turns on auto-merge, and gets no further.
Feedback: GitHub 531, 557 (3 and 4), 537, 486, 577 (last comment).
Screens, notifications, settings: none. Threat model: a sloppy agent. Bug classes: an untested merge that counts as tested, a user's file overwritten, a plugin lost.
Reuse: `allLanes`, `DEFAULT_CHECK` (`scripts/lanes/`), `analyse(root).lanes` (setup's own proposal), `pullFirst`, `ownFiles`, `prepareSettings`, `tagCommit` (`scripts/install/`), `pickUpdate` (`scripts/lib/dev-version.js`). New: none exists for "no lane at all", `scripts/lanes/no-lanes.js`.

## What was reproduced

23-12, on `fdd08889`, throwaway projects, `gh` and `claude` faked.

| Typed | What came out | Root cause |
|---|---|---|
| `check --no-post`, `"lanes": []` | exit 1, "check failed: no lane ran"; no step named | `scripts/lanes/check.js:172` |
| `merge 1`, no status yet | exit 1, "PR head … has no green local checks status; run trickster check on that commit" | `scripts/ship/proof.js:66` |
| `check`, `check --light`, `check --all`, `ship`, `"lanes": []` | **exit 0, and a green "local checks" status is posted** | `check.js:172` refuses an empty run only with `--no-post` |
| `merge 1` after that | **merged; "Merge gate green: ;", nothing was run** | `scripts/ship/merge-gate.js:235`: an empty list is green |
| `doctor`, `"lanes": []` | nothing about lanes | `scripts/checks/doctor.js:122` |
| `update --from-chat`, clean checkout, committed settings without trickster's rules | plugin new, project old, exit 1: "uncommitted files …: .claude/settings.json", on every retry | the update writes the file (`scripts/install/plugin-update.js:48`), its last step refuses it (`pull-first.js:102`) |
| the same with a changed `notes.txt` | plugin new, project old, exit 1 | the check runs last |
| the same with the user's own line in `.claude/settings.json` | **the line is gone**; on another branch even with exit 0 | dev channel: `git checkout --` of that file, `plugin-update.js:73` |
| `update --from-chat 420`, 421 comes out meanwhile | "FAIL install record local is on …421, not …420", plugin 421, project 419 | only the exact version counts, `plugin-update.js:78` |
| the plugin did not move and the new install fails | no plugin record left; two commands to type | `plugin-update.js:89` removes first; Claude Code then deletes plugin and cache (its docs, "plugin marketplace remove") |
| `switch`, `switch autoMerge on`, `profile`, `profile quick`, `check --plan`; base `dev`, GitHub default `main` without a config | exit 1, "refs/remotes/origin/main has no trickster.config.json" | `scripts/lib/config-base.js:22,28`: only origin/HEAD is read |

Not reproduced, left out:
- 531, "every merge is refused": only until a full `check` or `ship` ran; then it merges untested.
- 486, the record lost on the normal path: it goes only once another one is on the target. Only a failing re-install loses it.
- 537, leftovers of `trickster update` itself: it restores its backup. They come from the step before it.

## Use cases
- Checks or ships without a lane → Spec value 1
- Merges without a lane → Spec value 2
- Adds the first lane by PR → Spec value 3
- Finishes setup, or runs doctor, without a lane → Spec value 4
- Updates with own unsaved work → Spec value 5
- Updates while trickster's own settings lines are not committed → Spec value 6
- Updates while a newer version comes out → Spec value 7
- Updates and the plugin must be installed again, offline or not → Spec value 8
- Turns on auto-merge or picks a profile before the first release → Spec value 9

## User journeys
First and daily:
- 1. `ship` in a project without lanes 2. red, with the lane to add 3. a PR adds it, the user replies "approve lanes" 4. `merge` runs that lane and merges → test: no-lanes
- 1. `update --from-chat` on a clean checkout 2. plugin and project end on one version → test: update-finishes
- 1. base `dev`, default `main` without config 2. `switch autoMerge on` works → test: config-base-fallback
Failure and recovery:
- 1. `update` with unsaved work 2. refused before the plugin moves 3. commit, again, done → test: update-finishes
- 1. a re-install is needed and GitHub cannot be reached 2. nothing is removed → test: update-finishes
Another person or machine:
- 1. a merge elsewhere makes a newer version meanwhile 2. the update takes it and says so → test: update-finishes
Leaving and off: none: no new state, setting or switch; a project with lanes sees no change

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | No lane is never green, and the way out works | 4 |
| B | An update ends with plugin and project on one version, or changes nothing | 4 |
| C | The base config is found | 1 |

One PR.

## Spec values

**Part A**
1. **A check without a lane is red.** With no lane at all, extension lanes included, and no own `prGate.localCheck`: `check`, `--light`, `--all`, `--no-post`, `--plan` and `ship` exit not 0, post no status and print one line. It names the project's own test command when setup would find one.
   - Example: `no lane in trickster.config.json, so nothing tests this project and no merge can pass. Found a test command: add "lanes": [{"name":"unit","command":"npm test","files":["**"]}] in a PR; that PR is proven by its own lane once the user replies "approve lanes"`
   - Nothing found: the same, with `Add` and `"command":"<your test, build or lint command>"`.
   - A docs-only change is red too. On the GitHub route `ship` still opens the PR; its run is red with this line.
2. **A merge without a lane is refused with the same line.** The gate refuses an empty lane list, also over an old green status; the train uses the same gate.
   - Example: `Merge gate: no lane in trickster.config.json, …`
   - Without a status: today's line, then `The base has no lane in …`.
3. **The PR that adds the first lane is proven by that lane.** Only while the base has no lane, the gate runs the PR head's own lanes. Everything else stays the base's.
   - Example: the base has `[]`, the PR adds `unit`: `Merge gate: PR #1 at 1f27e17: lanes unit on 2 changed files`, `Merge gate green: unit`.
   - Not approved in this clone: refused as today, but "approve from this PR's checkout", since the base has no such lane.
   - It stays a config change: security review, no automatic merge.
4. **It is said early.** `doctor` prints `warning: no lane in …`, and `doctor --setup`, the last step of setup, `warn no lane in …`. Neither changes the exit code.

**Part B**
5. **The update asks first.** The checks and the pull of `pullFirst` run before the first change: unsaved files, a diverged branch, a merge in progress.
   - Example: `trickster update: uncommitted files in the main checkout: notes.txt; commit or stash them, then run trickster update. The plugin was not touched`, exit 1, no `claude` call.
   - Also for `--latest` and the update after a merge. The last step keeps its own check.
6. **`.claude/settings.json`: trickster's lines never block, the user's never go.**
   - A changed file is trickster's own when HEAD's text and the file's text become equal once trickster's marketplace, plugin entry and allow, ask and deny rules are put into both (lists compared without order). So leftovers of older versions count too.
   - Any other difference is the user's and is named.
   - After the `claude` calls the file gets back the bytes it had before them, instead of `git checkout`; the same for a worktree's file. Example: the user's own allow rule is still there.
7. **A newer version is taken.** When the plugin lands on a newer version than asked, and `pickUpdate` would take it without asking, the update goes on with it.
   - Example: `trickster 0.1.4-dev.421 came out during the update: taking it instead of 0.1.4-dev.420`. No re-install for it.
   - A new major: `trickster 1.0.0 came out during the update and is a new major: run /trickster:update --from-chat 1.0.0`, exit 1, no re-install.
   - The lines after a merge and at session start name the version that landed.
8. **Nothing is removed that cannot be put back.** Before `marketplace remove`, trickster's repository is asked for the tag.
   - No answer: `trickster's repository cannot be read (<reason>): nothing removed, the plugin stays as it is. Run /trickster:update again`, exit 1.
   - The add or the install fails after the remove: both are tried once more. Then today's two lines, after `the plugin is not installed now`.
   - A `remove` that fails because this scope never declared the marketplace is harmless: `skip`, not `FAIL`.

**Part C**
9. **The base config is found.** Refs in this order: origin/HEAD when it names base or live (as today), then base, then live. A ref without the file is passed over.
   - Example: default `main` without a config, base `dev`: `switch autoMerge on` prints `auto merge: on`.
   - No ref has it: today's error, naming the first ref.
   - A ref whose file cannot be read or parsed still stops.

## Touches
**Files and callers**:
- A: new `scripts/lanes/no-lanes.js` (loaded only when needed, budget `check.modules`); `scripts/lanes/check.js` (`runCheck`; caller `scripts/ship/ship.js`); `scripts/lanes/plan-line.js`; `scripts/ship/proof.js` (`localChecks`); `scripts/ship/merge-gate.js` (`runGate`; callers `merge.js`, `train.js`, `train-github.js`, `dev-release.js`); `scripts/checks/doctor.js` (`laneNotes`); `scripts/checks/setup.js`; `scripts/audit/budget-runs.js`
- B: `scripts/install/plugin-update.js` (`updateFromChat`, `register`; caller `latest.js`), `scripts/install/own-writes.js` (`ownFiles`; callers `pull-first.js`, `latest.js`), `scripts/install/plugin-settings.js` (`prepareSettings`, from a given text), `scripts/install/latest.js` (the landed version)
- C: `scripts/lib/config-base.js` (10 callers, among them `switches.js`, `workflow-mode.js`, `profile-gate.js`: they change only where it failed before)
- Texts: `docs/checks.md` (no lane), `skills/update/SKILL.md` step 3, new `docs/changes/1193-never-stuck.md`

**Old tests**: of 31 likely files (373 tests) run on a throwaway version, two tests fail. `test/install/dev-pin.test.js` "a committed settings file git cannot restore stops …" gets the new form (git is no longer asked); `test/unit/budgets.test.js` "the ceilings in git": its sample project (`scripts/audit/budget-runs.js`) has no lane; it gets an approved one and is measured again. `test/install/setup-install-part2.test.js`, `test/merge/dev-pin-merge.test.js`: their `moves: false` runs need `TRICKSTER_SOURCE` (value 8, not tried)
**Lanes**: ship, merge, install, lib, unit, story, codex, docs
**Build items**: 9
**Route**: risky (merge gate, permission rules file): security-reviewer beside the card-reviewer.
**In flight**:
| Work | Shared file | Who goes first |
|---|---|---|
| #1189 (w1121) | `scripts/audit/budget-runs.js` | #1189 |
| #1101 (PR 612) | none | either |
| #1191 (`docs/specs/story-list-line.md`) | `scripts/checks/doctor.js` (its part B, other functions), `docs/checks.md` (its part F) | this story |
| #1191, its update step (`migrations.js`, `backup.js`) | none, but it reaches users through the update repaired here | this story |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Let a project without lanes merge with a warning | the gate would say tested when nothing was |
| Record the settings write, as `update.js` does | the old version runs that step: projects stuck today stay stuck |
| Read `branches.base` before origin/HEAD | a changed local config could then pick any branch |
| Write Claude Code's plugin records back | its cache is deleted with them; the record would point at nothing |

Not included:
- offering a new test command in a project that already has lanes (531)
- the session-start line about a newer tag (486)
- refusing unsaved work on another branch than the base
- the GitHub route's merge text: the red run's log has the line

## Design probe
Uncovered: a project that wants no tests → Spec value 1 (a build or lint command is a lane).
General form: fail closed with the way out in the same line; check everything before the first change (preflight).
Wins: a merge gate hole closes.
Cost: one more fetch per update.
Changeability: the "no lane" rule and text are one file.

## Rollout
- No config or state format change, no migration.
- Someone stuck now is freed by the next update: its last step runs the new code.

## Contract
| Item | Change |
|---|---|
| exit code and status of `check` and `ship` without lanes | 0 and green → 1 (ship: 4) and none |
| `could not drop the claude CLI's edits …` | gone |
| `uncommitted files in the main checkout: …` | kept, with the new end of value 5 |

## Test plan
Journey no-lanes (`test/merge/no-lanes.test.js`), a real `trickster` run, fake `gh`:
  1. `check`, `--light`, `--all`, `--no-post`, `ship` without lanes → exit not 0, no status posted, nothing pushed, the lane in the line; a docs-only change too
  2. Refused: `merge` with an old green status → not merged, the line; the train the same
  3. A PR adds the first lane: not approved → refused; approved → the lane ran and it merged; the lane red → refused
  4. The base has a lane and the PR changes it → the base's lane runs, never the PR's
  5. An own `prGate.localCheck`, or an extension lane, without `lanes` → as today
Journey update-finishes (`test/install/update-finishes.test.js`), fake `claude` whose `remove` also drops the record:
  1. Clean checkout, settings without trickster's rules → exit 0, both on the new version; a second run the same
  2. Refused: `notes.txt` changed; the user's own settings line; a diverged branch → no `claude` call, every byte as before
  3. Settings left by an older version (some of today's rules, other order) → not a blocker; the same plus one user line → a blocker
  4. On another branch, and in a worktree with a stale record: the user's settings line is still there
  5. Race: a newer dev version lands at the update, or at the install → taken, named, both on it; a new major → exit 1, no re-install
  6. Source not readable → no `remove`; install fails once → second try, exit 0; twice → the two lines, exit 1
  7. After a merge and at session start: the line names the version that landed
Journey config-base-fallback (`test/unit/config-base-fallback.test.js`):
  1. origin/HEAD is live without a config, base has one → `switch autoMerge on`, `profile quick`, `check --plan` work
  2. No ref has one → today's error; a broken config on origin/HEAD → error, no fallback
  3. Both have one → origin/HEAD's is used
Rules (unit tests, same files): the line with npm, pytest and nothing found; a missing, broken or untracked settings file is never trickster's own
Can still fail: the real `claude` may treat its records differently than the fake. One real update in a throwaway project before the release, on the user's yes.
Test files: `test/merge/no-lanes.test.js`, `test/install/update-finishes.test.js`, `test/unit/config-base-fallback.test.js`

## Critique
None yet.

## Status
Spec only, 23-12. Decided unattended (each the recommended answer):
1. A full `check` or `ship` without lanes turns red, also for projects that merge that way today.
2. The PR that adds the first lane is proven by its own lane.
3. An own `prGate.localCheck` counts as a test.
4. A newer version is taken, except a new major.
5. origin/HEAD stays first; a ref without a config is passed over.
6. The overwritten settings line of the user (found while reproducing, in no report) is fixed here: same lines of code.

Tried on a throwaway version: values 1 to 6 and 9 work in the scenes above (value 3 at the gate, not a whole merge; value 6 not for a worktree's file). Value 7 took the newer version; the fake had no copy of it to finish with. Not tried: value 8, `doctor --setup`, the train.
Open: if the measured check passes a ceiling of `.trickster-baselines/budgets.json`, raising it needs the user's yes.
Next: critic, agreement, tests first.
