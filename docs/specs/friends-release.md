<!-- template: spec v4 -->
# The first release, for friends (#451)

Goal: on 24-12 a friend installs trickster from the README and gets a first story merged, and we can take a bad release back.
Who: a few friends of the owner; which systems they use is not known. The repository is public only for the free GitHub checks: no license, no public wording.
Screens, notifications, settings: none.
Reuse: the release form of `docs/specs/simple-install.md`, the `feedback` label. New: none exists for an issue template.
Not included: a release command, a GitHub Release page, a pull request template, a license.

## The walk
23-12, `fdd08889`, own temp folder, own Claude folder, real `claude` 2.1.332, a copy of the repository with a made-up 0.2.0 and 0.2.1.

| Step | Result |
|---|---|
| Install as the README says, today | **stuck at the first command**: `Remote branch stable not found` |
| The same with a `stable` branch at 0.2.0 | works |
| Pinned copy, git hooks, `doctor --setup`, story, commit | works, with the finds below |
| Update 0.2.0 to 0.2.1, stable channel | works, exit 0, story kept |
| Remove the plugin | works; the git hooks and trickster's rules in `.claude/settings.json` stay |
| `/trickster:setup` itself, approving a lane, the merge | **not walked**: refused to an agent. Config written by hand, setup read in the code. Step 6 of the day walks them |

Where a friend is stuck or must guess (new; no lanes, half updates and switches without a config are #1193):

| # | Find | Taken by |
|---|---|---|
| 1 | No `stable` branch: nobody can install | the day |
| 2 | Two update tests are red as soon as the version is a release number: the release check fails on the day | value 1 |
| 3 | `main` is red on both systems (a picture-order test; on Windows a text-size test too) | value 1 |
| 4 | A run by hand checks Linux only: the repository's setting is `{"main":["linux"]}` and by hand counts as `main` | the day, step 1 |
| 5 | One PC has one trickster source: the last `marketplace add` wins for every project. An update then moved a 0.2.1 project to 0.1.4-dev.420 | values 2 and 5 |
| 6 | Until the setup PR is merged and pulled, every commit on another branch is refused and `.trickster/` is not ignored there; the README does not say so | value 2 |
| 7 | `npm init` writes a `test` script that always fails; setup proposes it, so no check is ever green | value 4 |
| 8 | `docs/onboarding.md`, linked by `/where`, says private repository, version 0.1.3, pins moved by PR | value 3 |
| 9 | The README asks for a `feedback` label; a friend cannot set labels here | value 6 |
| 10 | How to remove trickster is written nowhere | value 2 |
| 11 | Unexplained: lane, pinned copy, merge train, dev channel, shim, check profile | values 2 and 3 |

## Use cases
- A friend wants to know what trickster does and try it → Spec value 2
- A friend starts from `npm init` → Spec value 4
- A friend wants it gone → Spec value 2
- A friend has a problem → Spec value 6
- A friend asks what is in this version → Spec value 7
- The owner releases, and takes a bad release back → Spec value 8

## User journeys
First and daily:
- 1. a friend follows the README 2. setup asks, the PR is merged and pulled 3. the first story is merged → test: friend-install
Failure and recovery:
- 1. the release check is red 2. no tag was made 3. fixed on `main`, tried again → test: release-version
- 1. the install fails after the tag 2. 0.2.1 follows, friends were not told yet → test: friend-install
Another person or machine:
- 1. a friend opens an issue 2. the template sets the label 3. it is triaged at session start → test: front-door
Leaving and off:
- 1. a friend runs the remove steps 2. commits and pushes work without trickster → test: friend-install

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The release check can be green | 3 |
| B | The texts a friend reads | 5 |
| C | Setup proposes no test command that always fails | 1 |

## Spec values
1. **The release check is green at a release number.** The two tests in `test/install/update.test.js` ("N to N+1 backs up…", "reverting the pin…") expect what a project without an exact version does today. The red tests on `main` are repaired: `test/unit/look-ok-chat.test.js`, `test/story/one-pr-per-story-after.test.js`.
2. **README, "Get started"** becomes the text under "README text". Only the stable install is offered. The rest of the README stays, except its line on what CI runs, which links `docs/checks.md`.
3. **`docs/onboarding.md`** keeps only what the README lacks: a teammate, a second clone, own git hooks. Install and update are links to the README.
   - Skill `where`, Glossary, gets **Lane** and **Pinned copy**, and its line "the pin moves by a PR" goes.
4. **No failing placeholder.** `proposeLanes` skips a `test` script that contains `no test specified`. The project then counts as one without a lane (#1193).
5. **`simple-install.md` is corrected:** version 0.2.0; the check is the GitHub run on both systems on the release commit itself; the owner tries the install with a separate Claude folder.
6. **A problem is reported by form:** `.github/ISSUE_TEMPLATE/problem.yml`, label `feedback` set by itself, three fields:
   - What did you want to do? (required)
   - What happened? Paste the message. (required)
   - What does `trickster doctor` print? (optional)
   - Above them: `Everyone can read this. Take out names, paths and secrets.`
7. **Release notes** are the text under "Release notes", as `## 0.2.0` at the top of `CHANGELOG.md`. The dev history stays below it.
8. **The way back** is the table under "The day". A tag or `stable` is never moved back.

### README text
```markdown
## Get started

trickster makes Claude Code work like a careful team. You say what you want; Claude asks what is unclear, writes the
failing tests first, builds it, has it reviewed, runs your tests and merges. A local page, the dashboard, shows where everything stands.

You need: Windows, macOS or Linux; Node 22 or later; git; Claude Code 2.1.275 or later, signed in; the GitHub CLI, signed
in (`gh auth login`); a project folder. It works on GitHub only. No git or GitHub repository yet? Setup offers both.

### Install
1. In a terminal, in your project's folder:
   claude plugin marketplace add chedlychihi/trickster#stable --scope project --sparse .claude-plugin agents bin hooks rules scripts skills
   claude plugin install trickster@trickster --scope project
2. Start Claude Code there and type `/trickster:setup`. Answer its questions; nothing is written before your OK.
   Claude Code asks you to allow each lane. A lane is one test command trickster may run, such as `npm test`.
3. Merge the setup pull request on GitHub, then `git switch main` and `git pull` (your main branch, if it has another name).
   Until then commits on other branches are refused.
   A new repository has no pull request: Claude asks you to allow `trickster first-push` instead.
4. Ask Claude to run `trickster doctor --setup`. No line may start with `fail`; each one names its fix.

### Your first story
A story is one piece of work. Start small:
1. Type: `Fix: the login form accepts an empty password` (something real in your project).
2. Answer the questions. Claude writes the failing test, fixes it and opens a pull request.
3. Say yes to the merge. `Where do things stand?` shows every story, at any time.
More than one: type `orchestrate`. Leaving the PC: say `going afk`.

### Update
Type `/trickster:update`. Your stories stay.

### Stop or remove
- Stop: close Claude Code. The dashboard keeps running; ask Claude to stop it first.
- Remove, in your own terminal:
  claude plugin uninstall trickster@trickster --scope project
  claude plugin marketplace remove trickster --scope project
  git config --unset core.hooksPath
  Did your project have its own git hooks folder? Set `core.hooksPath` back to it.
  Then delete `.trickster/` (your stories are in it), `trickster.config.json`, `.github/workflows/trickster-ci.yml`,
  the `## Workflow` part of `CLAUDE.md` and trickster's rules in `.claude/settings.json`, and commit.

### Something wrong?
Open an issue: https://github.com/chedlychihi/trickster/issues/new?template=problem.yml. Everyone can read it.
```

### Release notes
```markdown
## 0.2.0
The first release for friends.
- Work is a list of stories. An idea is talked through first, a feature gets a short spec, a fix a failing test.
- Agents build, others review. Light builds one story at a time, Normal two side by side.
- Nothing merges untested: your tests run on this PC or on GitHub. Main is protected, secrets are caught before a commit.
- The dashboard shows each story, its stage and what waits for you.
- Leaving? A night run or Away works on until a time you set, and stops at a share of your weekly Claude limit.
- Setup works on an empty folder too. An update keeps your stories and can go back.
Known: GitHub only. Setup finds test commands for JavaScript and Python; for others you name one. The dashboard has no stop command.
```

### Before the release, or later
| Must be merged | Why |
|---|---|
| Parts A, B and C | finds 2, 3 and 5 to 11 |
| #1193 | a project without tests is stuck |
| `main` green on both systems | the install is written for Windows first |

Later: every other open story, and four small finds:
- `doctor --setup` names no unapproved lane, and says `gh found` without a sign-in
- no command stops the dashboard
- a "[Retro] Session problems" story appears by itself in the Inbox
- the update prints 36 allow rules in one line

### The day
Nothing else merges between steps 2 and 8. "Claude" is the main conversation.

| # | Step | Command | Who | Checked |
|---|---|---|---|---|
| 1 | Windows on for runs by hand | `trickster profile --ci main=linux,windows` | owner (Allow) | it prints both systems |
| 2 | Release commit on its own branch | `git fetch origin`; `git worktree add --no-track -b release/0.2.0 <folder> origin/main`; both version files to 0.2.0; `git commit -am "Version 0.2.0"`; `git push origin release/0.2.0` | Claude, on the owner's yes | only the two files differ from `main` |
| 3 | Full check of that commit | `gh workflow run trickster-ci.yml --ref release/0.2.0`; `gh run watch <id>` | Claude | `check (ubuntu-latest)` and `check (windows-latest)` green on that commit, about 30 minutes |
| 4 | The yes to release | question, with the run's link | owner | |
| 5 | Tag and `stable` in one push | `git tag v0.2.0`; `git push --atomic origin HEAD:refs/heads/stable v0.2.0` | Claude | `git ls-remote origin stable v0.2.0`: one commit, twice |
| 6 | Install from the release, clean folder | `$env:CLAUDE_CONFIG_DIR = "<empty folder>"`, sign in, then the README up to a merged first story, then Remove | owner | no `fail` line; the story is Done; a commit works after Remove |
| 7 | Protect `stable` | GitHub, Settings, Rules: no force-push, no delete | owner | the rule is listed |
| 8 | Back to development | one merge on `main`; `trickster profile --ci main=linux`; `git push origin --delete release/0.2.0` | Claude, owner (Allow) | the new version is 0.2.1-dev.1 |
| 9 | Tell the friends | the README link | owner | after step 6 only |

Step 6 never uses the owner's own Claude folder: it would move every project on that PC to `stable` (find 5).

| It fails at | Way back |
|---|---|
| 3 | no tag exists: delete the branch, fix on `main` by PR, again from 2 |
| 5 | `--atomic`: nothing or both arrived; read `git ls-remote`, push again |
| 6 | tag and `stable` stay; fix on `main`, release 0.2.1 the same way; friends hear nothing yet |
| later, at a friend's | `trickster update --rollback`, then 0.2.1 |

## Touches
**Files and callers**:
- A: `test/install/update.test.js`, `test/unit/look-ok-chat.test.js` or the picture order it reads, `test/story/one-pr-per-story-after.test.js`
- B: `README.md`, `docs/onboarding.md`, `docs/specs/simple-install.md`, `CHANGELOG.md`, `skills/where/SKILL.md`, new `.github/ISSUE_TEMPLATE/problem.yml`
- C: `scripts/install/analyse.js` (`proposeLanes`; caller `analyse`, read by `setup.js` and #1193's proposal)
**Old tests**: `test/docs/phase4b-docs-targets.test.js` (README under 121 lines, links `docs/checks.md`), `test/install/setup.test.js` (README and onboarding name `/trickster:setup`)
**Lanes**: install, unit, story, docs
**Build items**: 9
**In flight**: #1193 goes first; it reads `analyse` and does not change it.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| Version 0.1.4 | friends would read 0.1.4 beside 420 development versions of the same number |
| Tag first, check after | a tag is never moved: a red check would burn the number |
| Offer `#main` in the README too | find 5 |
| A GitHub Release page | public wording, and nobody needs it to install |

## Design probe
Uncovered: a friend with a teammate → `docs/onboarding.md`, Spec value 3.
General form: release candidate: the exact commit is checked before it gets its name.
Wins: the day needs no local full check.
Cost: one Windows run, about 30 minutes; the owner's walk.
Changeability: the next release repeats the table with a new number.

## Rollout
No config or state change. Projects on the dev channel stay on it; after step 8 they get 0.2.1-dev.1.

## Contract
| Item | Change |
|---|---|
| `chedlychihi/trickster#stable`, tag `v0.2.0` | new, permanent |
| `setup --detect`, `lanes` | a placeholder `test` script is no longer proposed |
| README's `#main` install | gone from the text, still works |

## Test plan
Journey friend-install (by hand):
  1. the owner does step 6 of the day → a merged first story, then a project without trickster
Journey release-version (`test/install/update.test.js`):
  1. both tests pass at a dev version and, in a copy, at 0.2.0.
Journey front-door (`test/docs/front-door.test.js`):
  1. the form is there, sets `feedback`, warns that everyone can read it
  2. README and onboarding name no `private repository` and no `#main` install
Rules (`test/install/setup.test.js`): `npm init`'s `test` script gives no lane; a real one beside `test:x` still does.
Test files: `test/install/update.test.js`, `test/docs/front-door.test.js`, `test/install/setup.test.js`

## Status
23-12: drafted, no critic yet. Next: critic, questions, build A to C.
Tests at 0.2.0: two red, both in `test/install/update.test.js`. A second run over 99 more files was stopped unfinished: 853 passed, none red.
Not tried: setup, lane approval and merge as a friend; the push of `stable` through this repository's own hooks; `git config --unset core.hooksPath`; macOS and Linux; the ten minutes.

Questions:
1. Which number? **0.2.0 (Recommended)**: a clear first step for friends. Or 0.1.4: what the install spec says today.
2. If Windows is still red on 24-12? **Wait until it is green (Recommended)**: trickster is built for Windows first. Or release with the red test named in the notes.
3. Where do friends report? **The public issue form (Recommended)**: it lands in the triage by itself. Or a message to you, and you file it.
