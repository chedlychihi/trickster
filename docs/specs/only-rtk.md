<!-- template: spec v4 -->
# Only rtk, and it comes with setup (story #908)

Feature: trickster suggests one outside tool, rtk (shorter command output for Claude). Setup asks for it once, and on a yes installs one fixed version that trickster was
  tested with. The other five names leave the list. The shell guard reads through `rtk`, so a forbidden command stays forbidden behind it.
Goal: the owner, 12-12: a new project should not be sent to six tools; the one that pays off should simply be there. Today `trickster tools` prints six names without an install
  command by default, and the owner has to find and install each by hand.
Who: the owner of a project at its first setup; a teammate on their own PC; everyone whose agent types `rtk …`.
Flow:
  1. `/trickster:setup` reaches its end question. rtk is one option there, with one line: what it does, which version, what is written.
  2. A yes → Claude Code asks for `trickster setup --rtk`; that command downloads, checks, installs and switches on. A no → nothing, and not asked again.
  3. The next Claude Code session runs with rtk.
  4. `trickster setup --remove-rtk` takes away exactly what the command wrote.
Who can do what: only the owner's own yes installs or removes. An agent: neither, refused as for every `trickster setup`.
Created / changed: `~/.trickster/bin/rtk` (`rtk.exe` on Windows), one hook entry in `~/.claude/settings.json`, and a small record of both in `~/.trickster/rtk.json`.
Ends / cleanup: `--remove-rtk`; the downloaded archive is removed at the end, also after a failure.
Settings: none new. `tools.suggested` stays for a project's own names.
Notifications: one line at the end of the command; `trickster tools` and `doctor --setup` show the state.
Reuse: `scripts/install/shim.js` (the folder `~/.trickster/bin`, the fake-registry tests), `scripts/install/suggested.js` `toolStates`, `scripts/hooks/git-flags-parse.js` `WRAPPERS` and
  `RUNNERS` (how the guard reads through `sudo` and `env`), `scripts/lib/artifacts.js` (safe writes). New: the download with its checksum; none exists (searched `sha256`, `fetch(` under `scripts`).
Not included: updating rtk by itself; rtk's telemetry (off unless the user turns it on, and setup never does); rtk for Codex or other assistants; uninstalling tools a user already has; the rules that
  use `ui-ux-pro-max` or `humanizer` when a user has them (value 2).
Open questions: none for the draft; the owner's second round decides values 3, 4 and 6.

## Use cases

- The owner wants shorter command output without looking up a tool when they set up a project → Spec value 1
- The owner wants to know what is written on their PC when they are asked → Spec value 3
- The owner wants no unknown program on their PC when a download was changed → Spec value 4
- The owner wants trickster to work as before when they say no, or the download fails → Spec value 5
- A teammate already has rtk from another installer when they run setup → Spec value 5
- The owner wants the merge gate to hold when an agent writes `rtk gh pr merge` → Spec value 7
- A reviewer wants the whole diff when rtk shortens output → Spec value 6
- A project that listed its own tools wants to keep them when it updates → Spec value 2
- The owner wants rtk gone when it gets in the way → Spec value 8

## User journeys

First and daily:
- 1. setup's end question is answered with rtk ticked 2. the command installs the fixed version 3. `trickster tools` shows it with its version → test: rtk-setup
- 1. an agent runs `rtk git status` 2. it runs 3. it runs `rtk gh pr merge 1` 4. the guard refuses as without rtk → test: rtk-guard
Failure and recovery:
- 1. the download breaks or its checksum differs 2. nothing is installed or switched on 3. one line says why and how to try again → test: rtk-setup
- 1. `~/.claude/settings.json` does not parse 2. it is not touched 3. the line names the file → test: rtk-setup
Another person or machine:
- 1. a teammate's PC has rtk from winget 2. it is kept, only the hook is offered → test: rtk-setup
Leaving and off:
- 1. `--remove-rtk` 2. the hook entry and the file it wrote are gone, an rtk from elsewhere stays → test: rtk-setup

## Spec values

1. Setup's end question lists rtk as one option: `rtk <version>: shorter command output for Claude. Installs one program in ~/.trickster/bin and one hook in your Claude settings.` A yes runs
   `trickster setup --rtk`, which Claude Code asks the owner for, like every `trickster setup`. Asked once per setup; a teammate's setup offers it too.
2. The default of `tools.suggested` is `rtk` alone. A project's own list stays as it is, the five old names included. `trickster tools` and the session-start line show only what the list
   holds. The two rules that say "when skill `ui-ux-pro-max` (`humanizer`) is installed, use it" stay: they name no install and cost nothing without the skill.
3. The version is fixed in trickster, in one table: version, and per system the file name and its SHA-256. First version: 1.2.1, in daily use in this repository. A newer one comes with a trickster
   release after the tests ran with it. The edition is `rtk-oss` (Apache 2.0 only), since it is installed for every user.
4. `trickster setup --rtk`: downloads the one file of this system from rtk's GitHub release over HTTPS, compares the SHA-256, unpacks only the program, runs `rtk --version` and compares it, then
   writes the hook entry. Systems: Windows x64, macOS x64 and arm64, Linux x64 and arm64; another one gets one line and nothing is installed. Limit 120 seconds.
5. Any failure leaves the PC as it was, gives one line, and setup goes on. An rtk already on the PATH is never replaced: the line names its version, and only the hook is offered.
   Without rtk, trickster does what it does today.
6. The hook entry runs `rtk hook claude` with the program's full path, for Bash only, as rtk does it itself. `git diff`, `git show` and `gh pr diff` are left out of the shortening: a reviewer
   must see every line. Nothing is written in `CLAUDE.md`. An existing rtk entry in the settings is left as it is.
7. The guard: `rtk` counts as a runner in `git-flags-parse.js`, also by path, as `rtk.exe`, and with its words `proxy`, `bypass` and `run`. What is refused without rtk is refused behind it, by every shell gate and by
   `fact-guard`. Measured 13-12: `gh pr merge 1` and `git commit --no-verify` are refused, and with `rtk` in front both pass. This value ships first, as its own PR, whether or not anyone installs rtk.
8. `trickster setup --remove-rtk` removes the program it installed and the entry it wrote, both named in `~/.trickster/rtk.json`. An entry the user changed since is named and left.
9. `scripts/install/plugin-update.js` finds an npm-installed `claude.cmd` on Windows when `claude` itself is not found (from issue 78), through the resolver Codex already uses (`scripts/codex/settings.js`).

## Touches

**Files and callers**: part 1: `scripts/hooks/git-flags-parse.js`, `scripts/hooks/git-flags-nest.js`, `scripts/hooks/trust-guard.js` (its own `SKIP` list), `scripts/hooks/fact-guard.js`, `hooks/pinned.js` (`isGitWrite`).
  Part 2: new `scripts/install/rtk.js`; `scripts/install/setup.js`, `scripts/install/suggested.js`, `scripts/install/analyse.js`, `scripts/lib/config-tools.js`, `scripts/claude-tools.js`, `scripts/install/plugin-update.js`,
  `skills/setup/SKILL.md`, `docs/specs/switch-part-c.md` (value 3), `docs/specs/setup-flow.md`.
**Old tests**: `test/switch-part-c-tools.test.js` (the six names), `test/switch-part-c-setup.test.js`, `test/journeys/setup.test.js`, `test/tools/claude-tools.test.js`; the guard's tests by grep on `WRAPPERS`.
**Lanes**: unit, install, docs.
**Build items**: 1 in part 1, 4 in part 2.
**In flight**: none of the batch's stories touch these files; #874 may read `skills/setup`.

## Alternatives and non-goals

winget on Windows and brew elsewhere: only winget takes a fixed version, so the tested version would hold on one system. rtk's own install script: it runs the newest version, unchecked. Printing the command as
today: the owner asked that it comes with setup. `rtk init -g`: it also writes `RTK.md` and a line in the user's `CLAUDE.md`, which cost tokens in every session and are more to take back.
Bundling the program in trickster: 5 MB per system in a package that has no binaries.

## Design probe

Uncovered: how much rtk saves here → the first real run
General form: one table of fixed outside programs with checksums; rtk is its only row
Wins: the guard's hole closes for everyone who already uses rtk, whatever happens with setup.
Cost: one download of about 6 MB on a yes; a version to raise now and then.
Changeability: version and checksums are data in `scripts/install/rtk.js`.

## Rollout

No format step: an absent `tools.suggested` takes the new default, a written one stays. Part 1 first, then part 2.

## Contract

New: `trickster setup --rtk`, `--remove-rtk`, `~/.trickster/rtk.json`. Changed: the default of `tools.suggested`; the guard refuses behind `rtk`. Kept: `trickster tools`, a project's own list, "you run it;
trickster never runs it" for every tool but rtk.

## Test plan

Journey rtk-guard (`test/journeys/rtk-guard.test.js`):
  1. Each command the guard refuses today, with `rtk`, `rtk.exe`, a path to it, `rtk proxy` and `rtk bypass` in front → refused with the same reason
  2. `rtk git status`, `rtk ls` → allowed; `rtk` alone → allowed
Journey rtk-setup (`test/journeys/rtk-setup.test.js`, a local server and a fake program, a home folder in temp):
  1. Yes → program, hook entry, record; a second run changes nothing
  2. Wrong checksum, broken download, time limit, unreadable settings → nothing written, one line, exit code 1
  3. An rtk on the PATH → not replaced; only the hook
  4. Remove → its own two things gone, a changed entry named and left, a foreign rtk untouched
  5. An agent runs it → refused
Rules (unit tests): the table has every system with a 64-character checksum; the default list is rtk alone; a project's own list stays.
First real run: in a throwaway home folder, the real download on Windows; then one day with it here, and `rtk gain` read.
Test files: `test/journeys/rtk-guard.test.js`, `test/journeys/rtk-setup.test.js`, `test/unit/rtk-table.test.js`

## Critique

Scope round 12-12: setup asks once, in one line, and installs a fixed, tested version only on a yes; trickster works without it; the other five leave the list.

## Status
draft 1 of 13-12. Next: the critic, then the owner's second round.
