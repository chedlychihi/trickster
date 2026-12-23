<!-- template: spec v4 -->
# The first release, for friends (#451)

Goal: on 24-12 a friend installs from the README and merges a first story; we can fix a bad release.
Who: a few friends of the owner, systems unknown. Public repository only for free checks: no license, no public wording.
Screens, notifications, settings: none.
Reuse: the release form of `docs/specs/simple-install.md`, the `feedback` label. New: an issue template.
Not included: a release command or page, a pull request template, a license.

## What a friend meets
From the walk (under Status):

| # | Find (no lanes, half updates, switches without a config are #1193) | Taken by |
|---|---|---|
| 1 | No `stable` branch: nobody can install | the day |
| 2 | Two update tests turn red at a release number | value 1 |
| 3 | `main` is red on both systems | #1189 |
| 4 | A run by hand checks Linux only: it counts as `main`, set to `["linux"]` | step 1 |
| 5 | One PC has one trickster source: the last `marketplace add` wins for every project | values 2, 5 |
| 6 | Until the setup PR is merged and pulled, commits on other branches are refused; unsaid | value 2 |
| 7 | `npm init` writes an always-failing `test` script; setup proposes it | value 4 |
| 8 | `docs/onboarding.md` says private repository, 0.1.3, pins moved by PR | value 3 |
| 9 | The README asks for a `feedback` label a friend cannot set | value 6 |
| 10 | Removing trickster is written nowhere | value 2 |
| 11 | Unexplained: lane, pinned copy, merge train, dev channel, shim, check profile | values 2, 3 |

## Use cases
- A friend wants to try it, or wants it gone → Spec value 2
- A friend starts from `npm init` → Spec value 4
- A friend has a problem → Spec value 6
- A friend asks what is in this version → Spec value 7
- The owner releases, again later, and fixes a bad release → Spec value 8

## User journeys
First and daily:
- 1. a friend follows the README 2. setup asks, the PR is merged and pulled 3. the first story is merged → test: friend-install
Failure and recovery:
- 1. the release check is red 2. no tag was made 3. fixed on `main`, tried again → test: release-version
- 1. the first install fails after the tag 2. 0.2.1 follows, friends not told yet → test: friend-install
Another person or machine:
- 1. a friend opens an issue 2. the template sets the label 3. triaged at session start → test: front-door
Leaving and off:
- 1. a friend runs the remove steps 2. commits and pushes work without trickster → test: friend-install

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The release check can be green | 1 |
| B | The texts a friend reads | 6 |
| C | Setup holds on a friend's first day | 2 |

## Spec values
1. **The release check is green at a release number.** The two tests in `test/install/update.test.js` ("N to N+1 backs up…", "reverting the pin…") expect what a project without an exact version does today.
2. **README, "Get started"** becomes "README text". Only the stable install is offered. Its line on what CI runs links `docs/checks.md`; the rest stays.
3. **`docs/onboarding.md`** keeps only what the README lacks: a teammate, a second clone, own git hooks. It links the README for install and update.
   - Skill `where`, Glossary: add **Lane** and **Pinned copy**, drop "the pin moves by a PR".
4. **No failing placeholder.** `proposeLanes` skips a `test` script containing `no test specified`: a project without a lane (#1193).
5. **`simple-install.md` and `docs/checks.md` "The release run"** say: the release is a commit on `stable`, not a tag on the base; the GitHub run on both systems checks that commit; projects follow `stable`. `simple-install.md` also: 0.2.0, tried with a separate Claude folder.
6. **A problem is reported by form:** `.github/ISSUE_TEMPLATE/problem.yml`, sets label `feedback`.
   - Fields: What did you want to do? (required); What happened? Paste the message. (required); What does `trickster doctor` print? (optional).
   - Above them: `Everyone can read this. Take out names, paths and secrets.`
7. **Release notes** go as `## 0.2.0` at the top of `CHANGELOG.md`, above the dev history.
8. **A release is one commit** with parents `[old stable, base head]` (the first: `[base head]`), as `simple-install.md` value 2 says, so `stable` only moves forward. A tag or `stable` is never moved back.
   - The release line in `CLAUDE.md` is the user's to change (question 3), not a build item.
9. **Two day-one faults**, one build item:
   - `path.matchesGlob` (story filing) came in Node 22.5.0: `engines` says `>=22.5`, and `doctor --setup` fails below it and names it.
   - `redact` drops only the password of an `ssh://` address, and cuts at the last `@` before the host.

### README text
```markdown
## Get started

trickster makes Claude Code work like a careful team. You say what you want; Claude asks what is unclear, writes the
failing tests first, builds, has it reviewed, runs your tests and merges. A local page, the dashboard, shows where everything stands.

You need: Windows, macOS or Linux; Node 22.5 or later; git; Claude Code 2.1.275 or later and the GitHub CLI
(`gh auth login`), both signed in; a project folder. GitHub only. No git or GitHub repository yet? Setup offers both.

### Install
1. In a terminal, in your project's folder:
   claude plugin marketplace add chedlychihi/trickster#stable --scope project --sparse .claude-plugin agents bin hooks rules scripts skills
   claude plugin install trickster@trickster --scope project
2. Start Claude Code there and type `/trickster:setup`. Answer its questions; nothing is written before your OK.
   Claude Code asks you to allow each lane: one test command trickster may run, such as `npm test`.
3. Merge the setup pull request on GitHub, then `git switch main` (or your main branch) and `git pull`.
   Until then commits on other branches are refused.
   A new repository has no pull request: Claude asks you to allow `trickster first-push` instead.
4. Ask Claude to run `trickster doctor --setup`. No line may start with `fail`; each one names its fix.

### Your first story
A story is one piece of work. Start small:
1. Type: `Fix: the login form accepts an empty password` (something real in your project).
2. Answer the questions. Claude writes the failing test, fixes it and opens a pull request.
3. Say yes to the merge. `Where do things stand?` shows every story.
More than one: type `orchestrate`. Leaving the PC: say `going afk`.

### Update
Type `/trickster:update`. Your stories stay.

### Stop or remove
Stop: ask Claude to stop the dashboard, then close Claude Code.

Remove, in this order:
1. While trickster still runs: ask Claude to stop the dashboard. Said yes to rtk or the PATH shim (they serve all your
   projects)? In your own terminal: `trickster setup --remove-rtk`, then `trickster setup --remove-shim`.
   No `trickster` command: `node .trickster/pkg/v<version>/bin/trickster.js setup --remove-rtk`.
2. In every clone, in your own terminal: `git config --unset core.hooksPath`. Had your own hooks folder?
   `.trickster/githooks/chain.json` names it: set `core.hooksPath` back to it.
3. On GitHub, revert the setup pull request, merge, pull. No such pull request: delete `trickster.config.json`
   and `.github/workflows/trickster-ci.yml`, and commit.
4. `claude plugin uninstall trickster@trickster --scope project`
   `claude plugin marketplace remove trickster --scope project`
5. Delete `.trickster/` (your stories are in it).
6. Delete the `statusLine` entry in `.claude/settings.local.json`. `CLAUDE.md` and `.claude/settings.json` should hold nothing of trickster's.

### Something wrong?
Open an issue: https://github.com/chedlychihi/trickster/issues/new?template=problem.yml. Everyone can read it.
```

### Release notes
```markdown
## 0.2.0
The first release for friends.
- Work is a list of stories. An idea is talked through, a feature gets a short spec, a fix a failing test.
- Agents build, others review. Light builds one story at a time, Normal two side by side.
- Nothing merges untested: tests run on this PC or on GitHub. Main is protected; secrets are caught before a commit.
- The dashboard shows each story, its stage and what waits for you.
- Leaving? A night run or Away works until a time you set, and stops at a share of your weekly Claude limit.
- Setup works on an empty folder too. An update keeps your stories and can go back.
Known: GitHub only. Setup finds test commands for JavaScript and Python; else you name one. The dashboard has no stop command.
```

### Before the release, or later
| Must be merged, in this order | Why |
|---|---|
| Workflow gaps run of 23-12 (#1189, PR 613: approved, merging) | takes find 3 |
| A new project is never stuck (#1193) | a project without tests is stuck |
| Hook and settings PRs cannot merge unreviewed (#851) | a safety gap a friend would get |
| Parts A, B and C | finds 2, 5 to 11, value 9 |

The smaller story model (#1191, #1192) and the cost story (#1190) go in only if both story model parts are merged and tried by then, never one without the other; else the next version.

Later: every other open story, and: `doctor --setup` names no unapproved lane, says `gh found` without sign-in; no dashboard stop command; a self-made "[Retro]" story; 36 allow rules on one update line.

### Step 0, before the day: the owner's walk
A throwaway private repository, an empty `CLAUDE_CONFIG_DIR`, the README with `#main` for `#stable`.
- No to the PATH shim and rtk: both reach past the throwaway folder.
- Install, setup, lane approval, setup PR, a first story merged.
- `update --rollback` once a second version is saved; then a new session, which moves forward again.
- Remove as the README says; then a commit works. Delete the repository and both folders.
- What fails is fixed on `main` before the day.

### The day
Nothing else merges between steps 2 and 8. "Claude" is the main conversation; `<id>` is the release commit.

| # | Step | Command | Who | Checked |
|---|---|---|---|---|
| 1 | Windows on for runs by hand | `trickster profile --ci main=linux,windows` | owner (Allow) | prints both systems |
| 2 | Names free | `git tag -l "v0.2.*"`; `git ls-remote origin refs/heads/stable refs/tags/v0.2.0` | Claude | all empty; else name each, local or remote, and wait |
| 3 | Release commit | `git fetch origin`; `git worktree add --detach <folder> origin/main`; both version files to 0.2.0; there `git add` them; `git write-tree`; `git commit-tree <tree> -p <base head> -m "Version 0.2.0"`; `git push origin <id>:refs/heads/release/0.2.0` | Claude, on the owner's yes | only those files differ from `main` |
| 4 | Full check | `gh workflow run trickster-ci.yml --ref release/0.2.0`; `gh run watch <run>` | Claude | `check (ubuntu-latest)` and `check (windows-latest)` green on `<id>`, about 30 minutes |
| 5 | Yes to release; protect | GitHub, Settings, Rules: `stable` no force-push, no delete; tags `v*` no update, no delete | owner | both rules listed |
| 6 | One push | `git push --atomic origin <id>:refs/heads/stable <id>:refs/tags/v0.2.0` (never `--tags`) | Claude | `git ls-remote origin stable v0.2.0`: `<id>` twice |
| 7 | Install the release | empty `CLAUDE_CONFIG_DIR`, sign in, README install and setup, `doctor --setup`; no to shim and rtk | owner | no `fail` line |
| 8 | Back to development | one merge on `main`; `trickster profile --ci main=linux`; `git push origin --delete release/0.2.0`; `git worktree remove <folder>` | Claude, owner (Allow) | new version 0.2.1-dev.1 |
| 9 | Tell the friends | the README link | owner | only after step 7 |

Steps 0 and 7 never use the owner's own Claude folder: it would move every project on that PC (find 5).

**Next release:** same table, its number. Step 2 expects `stable` at the last release. Step 3 adds `-p <old stable>` first: the id from `git ls-remote origin stable`, after `git fetch origin stable`. Installed friends take it at their next session start, maybe before step 7: step 0 carries more weight then.

| It fails | Way back |
|---|---|
| step 4 | no tag yet: delete the release branch, fix on `main` by PR, again from 3 |
| step 6 | `--atomic`: both or nothing; read `git ls-remote`, push again |
| step 7 | tag and `stable` stay; fix on `main`, release 0.2.1; friends hear nothing yet |
| at a friend's, first version | `update --rollback` has no earlier copy. Run Remove, or close and wait for 0.2.1, then `/trickster:update` |
| at a friend's, later version | the owner releases a fix; the friend types `/trickster:update`. `update --rollback` holds only until the next session start |

## Touches
**Files and callers**:
- A: `test/install/update.test.js`
- B: `README.md`, `docs/onboarding.md`, `docs/specs/simple-install.md`, `docs/checks.md`, `CHANGELOG.md`, `skills/where/SKILL.md`, new `.github/ISSUE_TEMPLATE/problem.yml`
- C: `scripts/install/analyse.js` (`proposeLanes`; caller `analyse`, read by `setup.js` and #1193's proposal), `package.json`, `scripts/checks/setup.js`, `scripts/install/repo-state.js` (`redact`; callers `first-push.js`, `fresh-repo.js`)
**Old tests**: `test/docs/phase4b-docs-targets.test.js` (README under 121 lines, links `docs/checks.md`), `test/install/setup.test.js` (README and onboarding name `/trickster:setup`)
**Lanes**: install, docs
**Build items**: 9
**In flight**: #1189, then #1193; #1193 reads `analyse`, does not change it.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Tag first, check after | a red check would burn the number |
| Offer `#main` in the README | find 5 |
| Release PR as the one merge on `main` | `trickster merge` writes a dev version onto a PR; the merge commit is not the checked one |
| Version commit on the base head alone | the second release is refused: not a fast-forward |
| A second glob matcher for old Node | one `engines` line does it |

## Design probe
Uncovered: a friend with a teammate → value 3.
General form: a release candidate, checked before it gets its name.
Wins: no local full check on the day.
Cost: one Windows run, about 30 minutes; the owner's walk.
Changeability: the table repeats.

## Rollout
No config or state change. Dev projects get 0.2.1-dev.1 after step 8.

## Contract
| Item | Change |
|---|---|
| `chedlychihi/trickster#stable`, tag `v0.2.0` | new, permanent; `stable` only moves forward |
| Node | 22.5 or later (was 22) |
| `setup --detect`, `lanes` | a placeholder `test` script is not proposed |
| README's `#main` install | gone from the text, still works |

## Test plan
Journey friend-install (by hand):
  1. the owner does step 0 → a merged first story, then a project without trickster
  2. the owner does step 7 → `doctor --setup` has no `fail` line
Journey release-version (`test/install/update.test.js`):
  1. both tests pass at a dev version; step 4 runs them at 0.2.0.
Journey front-door (`test/docs/phase4b-docs-targets.test.js`):
  1. the form sets `feedback` and warns that everyone can read it
  2. README and onboarding name no `private repository` and no `#main` install
Rules:
- `test/install/setup.test.js`: `npm init`'s `test` script gives no lane; a real one beside `test:x` still does.
- `test/install/setup.test.js`: `engines` and the Node check name 22.5.
- `test/install/fresh-repo-setup.test.js`: `redact` prints no password of `ssh://u:p@w@host/x`, keeps `u`.
Test files: those above.

## Critique
| # | Finding | Taken or declined, and why |
|---|---|---|
| 1 | Trial tags and `origin/stable` are still in the clone; protect before the push | taken: step 2, push by id, rules at step 5; deleting waits for question 2. Also: the local `origin/stable` is stale, so the old `stable` id is read from the remote |
| 2 | A second release is refused | taken: release commit with both parents; a release PR declined (Alternatives). `docs/checks.md` in Touches; `CLAUDE.md` text under value 8 |
| 3 | `update --rollback` does not help a first install and does not last | taken: two rows in the way back; tried in step 0 |
| 4 | The day holds too much | taken: step 0; the day keeps install, setup, `doctor --setup` |
| 5 | What must be merged | taken: #1189, #1193, #851, A to C; story model and cost story as written; question 1 |
| 6 | Order of Remove | taken; names checked in `shim.js`, `rtk.js`, `statusline.js`, `git-hooks.js`. Not tried: step 0 |
| 7 | Red tests on `main` | taken: #1189 has them; only the two update tests stay |
| 8 | Cut what adds little | taken: no `front-door.test.js`, no second update run at 0.2.0, no story walk on the day. Kept: issue form, short notes, Windows run before the tag |
| 9 | `path.matchesGlob` is missing before Node 22.5.0 (Node docs) | taken: value 9. `CLAUDE.md` still says Node >= 22 |
| 10 | An `ssh://` password is printed; a password with `@` is cut wrongly | taken: value 9. An `ssh://git:secret@github.com` origin then counts as GitHub; git keeps the real address |

## Status
23-12: drafted, critic taken in. Next: questions, then step 0 and build A to C.
Walk, 23-12, `fdd08889`, own temp and Claude folders, `claude` 2.1.332, a repository copy with a made-up 0.2.0 and 0.2.1. Worked: install with a `stable` branch, pinned copy, git hooks, `doctor --setup`, story, commit, update to 0.2.1, plugin removal (hooks and rules stay). Not walked (refused to an agent): `/trickster:setup`, lane approval, the merge.
Release steps tried 23-12 in a throwaway repository with a bare origin: two releases by steps 3 and 6 both pushed; the second is a fast-forward of the first and differs from the base head only in the two version files. The old form's second push was refused (`non-fast-forward`), and no tag arrived.
Tests at 0.2.0: two red, both in `test/install/update.test.js`. A second run over 99 more files was stopped unfinished: 853 passed, none red.
Not tried: setup, lane approval and merge as a friend; Remove; the pushes through this repository's own git hooks; GitHub's rules on `stable` and `v*`; macOS and Linux; the ten minutes.

Questions:
1. Should the release wait for the smaller story model? **No: release 24-12 with what is merged (Recommended).** Example: only #1191 is merged on 24-12, so neither part ships. Or move the day until both are tried.
2. May the trial's local tags and `origin/stable` be deleted? **Yes, before the day (Recommended).** Example: `git tag -d v0.2.0 v0.2.1`, `git update-ref -d refs/remotes/origin/stable`; else step 2 stops on them.
3. Should `CLAUDE.md` take this release line? **Yes (Recommended).** Example: today it says `check --all`; the new line says the GitHub run on both systems.
   > Release (owner's yes): a release commit with parents [old `stable`, base head] and the version; the GitHub run green on both systems on it; `stable` and tag `v<version>` pushed by commit id in one `git push --atomic`, never `--tags`; then one merge on `main` (`docs/specs/friends-release.md`).
4. Which number should it be? **0.2.0 (Recommended).** Example: a friend reads "0.2.0", not a 0.1.4 beside 420 development versions of it. Or 0.1.4, as the install spec says.
5. What if Windows is still red on 24-12? **Wait until it is green (Recommended).** Example: a red path test means no tag that day. Or release with the red test named in the notes.
6. Where should friends report? **The public issue form (Recommended).** Example: "setup stopped at lanes" lands in the triage by itself. Or a message to you, and you file it.
