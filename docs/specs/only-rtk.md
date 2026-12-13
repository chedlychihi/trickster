<!-- template: spec v4 -->
# Only rtk, and it comes with setup (story #908; part 1 was #921)

Feature: trickster suggests one outside tool, rtk (shorter command output for Claude). Setup asks for it once, and on a yes installs one fixed version that trickster was
  tested with. The other five names leave the list. The shell guard reads through `rtk`, so a forbidden command stays forbidden behind it.
Goal: the owner, 12-12: a new project should not be sent to six tools; the one that pays off should simply be there. Measured 13-12 on this PC with `rtk gain`: 6,508 commands through rtk,
  21.6% of their output saved. Nearly all of it was typed by hand or by a rule: rtk's own hook is not on here.
Who: the owner of a project at its first setup; a teammate on their own PC; everyone whose agent types `rtk …`.
Flow:
  1. `/trickster:setup` reaches its end question. rtk is one option there, with one line: what it does, which version, what is written.
  2. A yes → Claude Code asks for `trickster setup --rtk`; that command downloads, checks, installs and switches on. A no → nothing, and not asked again.
  3. The next Claude Code session runs with rtk.
  4. `trickster setup --remove-rtk` takes away exactly what the command wrote.
Who can do what: only the owner's own yes installs or removes. An agent: neither, refused as for every `trickster setup`.
Created / changed, all in the user's home: `~/.trickster/bin/rtk` (`rtk.exe` on Windows), that folder on the user's PATH (the shim's step), one hook entry in Claude's user settings, rtk's own
  `config.toml` when there is none, and a record of these in `~/.trickster/rtk.json`.
Ends / cleanup: `--remove-rtk`; the downloaded archive is removed at the end, also after a failure.
Settings: none new. `tools.suggested` stays for a project's own names.
Notifications: one line at the end of the command; `trickster tools` and `doctor --setup` show the state.
Reuse: `scripts/install/shim.js` (the folder `~/.trickster/bin`, the fake-registry tests), `scripts/install/suggested.js` `toolStates`, `scripts/hooks/git-flags-parse.js` `WRAPPERS` and
  `RUNNERS` (how the guard reads through `sudo` and `env`), `scripts/lib/artifacts.js` (safe writes). New: the download with its checksum; none exists (searched `sha256`, `fetch(` under `scripts`).
Not included: updating rtk by itself; rtk's telemetry (off unless the user turns it on, and setup never does); rtk for other assistants; uninstalling tools a user already has; the rules that use
  `ui-ux-pro-max` or `humanizer` when a user has them (value 2); finding an npm-installed `claude.cmd` (issue 78): another concern, it goes to #881.
Open questions: none.

## Use cases

- The owner wants shorter command output without looking up a tool when they set up a project → Spec value 1
- The owner wants to know what is written on their PC when they are asked → Spec value 1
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

1. Setup's end question lists rtk as one option: `rtk <version>: shorter command output for Claude, in all your projects. Installs one program in ~/.trickster/bin, puts that folder on your PATH and adds one hook to
   your Claude settings.` A yes runs `trickster setup --rtk`, which Claude Code asks the owner for, like every `trickster setup`. Asked once per setup; a teammate's setup offers it too.
2. The default of `tools.suggested` is `rtk` alone. A project's own list stays as it is, the five old names included. `trickster tools` and the session-start line show only what the list
   holds. The two rules that say "when skill `ui-ux-pro-max` (`humanizer`) is installed, use it" stay: they name no install and cost nothing without the skill.
3. The version is fixed in trickster, in one table: version, and per system the file name and its SHA-256 from the release. First version: 1.2.1, the one used here daily, not the newer 1.3.0; a newer one comes with a
   trickster release after a day's use. The edition is `rtk-oss` (Apache 2.0 only), since every user gets it; the one used here is the other edition, so the first real run runs `rtk-oss` before the version is settled.
4. `trickster setup --rtk`: downloads the one file of this system from rtk's GitHub release over HTTPS, compares the SHA-256, unpacks only the program with the system's `tar` (Windows 10 and later have it, it reads zip too;
   none: one line, nothing installed), runs `rtk --version` and compares it. Systems: Windows x64, macOS x64 and arm64, Linux x64 and arm64 (the `musl` files); another one gets one line. Limit 120 seconds.
   The hook is written last, and only when `rtk` runs by its bare name in a new shell, because rtk's hook turns `git status` into `rtk git status`: without the PATH every command would fail. On macOS and Linux the
   PATH line is printed for the shell profile, as for the shim, and a second `--rtk` then writes the hook. The last line says: restart Claude Code.
5. Any failure leaves the PC as it was, gives one line, and setup goes on. An rtk already on the PATH is never replaced: the line names its version and says it is not the tested one, and only the hook is offered.
   Any hook entry that already names rtk (`rtk hook`, `rtk-rewrite`): nothing is written, two rewriting hooks would fight. Without rtk, trickster does what it does today.
6. The hook entry runs a safety step of trickster, a file in `~/.trickster/bin` that `--rtk` copies there, for Bash only. The step asks `rtk hook claude` (the program's full path) and passes its answer on only when that
   takes away no question or refusal the user has today, and adds no new question; else it prints nothing and the command runs as typed:
   - an ask or deny rule of the user, the project, the project's local settings or the managed settings could name the command or a part of it → as typed; in doubt it could; a settings file that cannot be read → as typed
   - rtk's version is more than `rtk` in front of the same words (`cat .env` → `rtk read .env`) → as typed; with an ask or deny rule on reading or editing files, every command that reads files → as typed
   - where Claude Code would ask by itself (every mode but auto and bypass), only a command rtk answers "allow" for, which an allow rule of the user names
   - rtk fails, hangs or prints something else → as typed, within 5 seconds and never a refusal
   Its paths are quoted and with forward slashes. It goes into the settings of the Claude folder in use (`CLAUDE_CONFIG_DIR`, else `~/.claude`). Nothing is
   written in `CLAUDE.md`. A reviewer must see every line of a change: commands that print one (`git diff`, `git show`, `git log -p`, `git format-patch`, `gh pr diff`, `gh api`) are left out through rtk's own
   `exclude_commands`, written only when the user has no rtk config; with one, the missing names are printed. The build proves each with `rtk hook check` on the fixed version first; one that does not hold is named in
   the reviewers' texts as `rtk bypass <command>`.
7. The guard reads through `rtk`, in every gate that judges a command by its first word: git-flags, no-python, shell-traps, pr-format and trust-guard, in Bash and PowerShell, as `rtk`, `rtk.exe`, a path to it and with options
   in front. rtk has many words that run a command (`proxy`, `bypass`, `run`, `err`, `test`, `summary`), and more with each version, so there is no list of them: a whole rtk call that holds a guarded command is refused, as for
   `xargs`. Measured 13-12: `gh pr merge`, `git commit --no-verify`, `python -c`, a foreground `sleep` and `gh pr create` are judged today, and pass with `rtk` in front. `rtk trickster setup` from an agent is refused too.
   This value ships first, as its own PR, whether or not anyone installs rtk.
8. `trickster setup --remove-rtk` takes back only what `~/.trickster/rtk.json` names: the program, the hook entry, the config file if unchanged. The PATH folder stays while the shim uses it. An entry the user changed
   since is named and left; a hook or an rtk the user had before is never touched.

## Touches

**Files and callers**: part 1 is merged (#921). New `scripts/install/rtk.js`, `scripts/install/rtk-fetch.js`, `scripts/install/rtk-hook.js`, `scripts/install/rtk-step.js`; `scripts/install/shim.js` (its PATH step, shared), `scripts/install/setup.js`, `scripts/install/suggested.js`, `scripts/install/analyse.js`, `scripts/lib/config-tools.js`,
  `scripts/claude-tools.js`, `skills/setup/SKILL.md`, `docs/specs/switch-part-c.md` (value 3), `docs/specs/setup-flow.md`, `trickster.config.json` (the test files' lanes).
**Old tests**: `test/switch-part-c-tools.test.js` (the six names), `test/switch-part-c-setup.test.js`, `test/journeys/setup.test.js`, `test/tools/claude-tools.test.js`; the guard's tests by grep on `WRAPPERS`.
**Lanes**: unit, install, docs.
**Build items**: 2 in part 1, 5 in part 2.
**In flight**: none of the batch's stories touch these files; #874 may read `skills/setup`.

## Build rules

From the two safety reads of 13-12; they say how the values are built and change none of them.

a. Every program is started by its full path, with the new temp folder as working folder: `%SystemRoot%\System32\tar.exe` (`/usr/bin/tar` elsewhere; Git Bash's own `tar` reads no zip), the unpacked
   rtk, and `reg` in the PATH step shared with the shim. A `tar.exe` or `rtk.exe` in the project folder is never run.
b. "Runs by its bare name in a new shell" (value 4): on Windows the PATH is read again from the registry (user and machine), `rtk.exe` is looked up in it, and that file is run; so one `--rtk` is enough there.
c. No hook entry is written for any rtk, the user's own included, before that exact file answered `rtk hook check` on a fixed sample as expected; else one line with its version. The entry has a time limit.
d. `~/.trickster/rtk.json` says what is trickster's: a program at `~/.trickster/bin/rtk` that it names is ours whatever its version, so a second project or a clone with another table replaces nothing,
   re-records nothing and says "installed by trickster, version <x>". The record is written before the first change and completed step by step.
e. The record lists each Claude settings file that got the entry. A second `--rtk` under another `CLAUDE_CONFIG_DIR` adds the missing entry; `--remove-rtk` takes it out of every one and names one it cannot read.
   It deletes a program only at the path it computes itself, never at one read from the record, and takes the hook off before the program.
f. `--remove-shim` keeps the PATH entry while rtk is installed; `--remove-rtk` takes it away only when the record says rtk added it and no shim is left.
g. One lock in the home folder, not the clone's, is held for all writes of `--rtk` and `--remove-rtk`. The program is written under a temp name and renamed. A failure before that rename leaves nothing; after it, the
   record names what stands and a second `--rtk` finishes it.
h. Version and checksums are a constant in the code: no variable, setting or project file changes them. A test may move only the address, and only to `http://127.0.0.1:<port>`. The download stops above 20 MB.
i. `--rtk` and `--remove-rtk` refuse an agent in the command itself too, as `trickster profile` does, not only through Claude Code's question.
j. The merge waits for the recorded real run: a command an ask rule names still asks, the guard still refuses with both hooks present, and how long the safety step takes per command.

## Alternatives and non-goals

winget on Windows and brew elsewhere: only winget takes a fixed version, so the tested version would hold on one system. rtk's own install script: it runs the newest version, unchecked. Printing the command as
today: the owner asked that it comes with setup. `rtk init -g`: it also writes `RTK.md` and a line in the user's `CLAUDE.md`, which cost tokens in every session and are more to take back.
Bundling the program in trickster: 5 MB per system in a package that has no binaries.

## Design probe

Uncovered: how much rtk saves here → the first real run
General form: one table of fixed outside programs with checksums; rtk is its only row
Wins: the guard's hole closes for everyone who already uses rtk, whatever happens with setup.
Cost: one download of about 6 MB on a yes; a version to raise now and then; a hook that runs before every Bash command in all the user's projects.
Changeability: version and checksums are data in `scripts/install/rtk.js`.

## Rollout

No format step: an absent `tools.suggested` takes the new default, a written one stays. Part 1 first, then part 2.

## Contract

New: `trickster setup --rtk`, `--remove-rtk`, `~/.trickster/rtk.json`. Changed: the default of `tools.suggested`; the guard refuses behind `rtk`. Kept: `trickster tools`, a project's own list, "you run it;
trickster never runs it" for every tool but rtk.

## Test plan

Journey rtk-guard (`test/journeys/rtk-guard.test.js`):
  1. Each command the gates refuse today, with `rtk`, `rtk.exe`, a path to it, an option, and `proxy`, `bypass`, `run`, `err` in front, in Bash and PowerShell → refused with the same reason
  2. `rtk git status`, `rtk ls`, `rtk` alone → allowed
Journey rtk-setup (`test/journeys/rtk-setup.test.js`, a local server and a fake program, a home folder in temp):
  1. Yes → program, PATH, hook entry, config, record; a second run changes nothing
  2. Wrong checksum, broken download, no `tar`, time limit, unreadable settings → nothing written, one line, exit code 1
  3. `rtk` does not run by its bare name → no hook, the line says what is missing
  4. An rtk on the PATH → not replaced, named as untested; a hook that names rtk → nothing written
  5. Remove → its own things gone; a changed entry named and left; a hook the user had before untouched
  6. An agent runs it, also as `rtk trickster setup --rtk` → refused
  7. A planted `tar.exe` and `rtk.exe` in the project folder → never run; a served file with another checksum → refused whatever the address
  8. A second project, and a clone with another table version → nothing replaced, "installed by trickster"; two runs at once → one entry
  9. Two Claude folders → the entry in both, remove clears both; `--remove-shim` with rtk installed → the PATH entry stays
  10. An rtk of the user that does not answer `hook check` → no entry, its version named
Journey rtk-step (`test/journeys/rtk-step.test.js`, a fake rtk, settings files in temp, the step run as Claude Code runs it):
  1. An ask and a deny rule in each of the four settings files, written `gh pr merge:*`, `gh pr merge *`, `gh pr merge*` and `*merge*`, the command alone, after `&&`, in `$( )` and behind a variable → as typed
  2. `cat .env`; `grep x .env` with a rule on reading → as typed
  3. Default mode: rtk says "allow" → shortened; rtk says nothing → as typed. Auto and bypass: shortened in both cases
  4. rtk missing, failing, hanging, printing rubbish; a broken settings file; broken input → as typed, exit code 0, no refusal
Rules (unit tests): the table has every system with a 64-character checksum; the default list is rtk alone; a project's own list stays.
First real run: `rtk-oss` 1.2.1 on Windows in a throwaway home folder, with each left-out command through `rtk hook check`; then, on the owner's yes, one day with the hook on here: the guard still refuses with both hooks
  present, an ask rule still asks for a rewritten command, and `rtk gain` before and after.
Test files: `test/journeys/rtk-guard.test.js`, `test/journeys/rtk-setup.test.js`, `test/unit/rtk-table.test.js`

## Critique

Scope round 12-12: setup asks once, in one line, and installs a fixed, tested version only on a yes; trickster works without it; the other five leave the list.
Critic: spec-reviewer 13-12 at 47dd5cd1, 8 findings
- rtk's hook needs `rtk` on the PATH, or every command fails → Spec value 4
- the guard's gap is wider than git-flags, and a list of rtk's words goes stale → Spec value 7
- a hook entry cannot leave commands out, rtk's own config does → Spec value 6
- hooks run side by side, and a rewritten command may pass an ask rule → the first real run checks both; quoted path → Spec value 6
- which Linux file, how to unpack, and the tested edition is not the shipped one → Spec values 3 and 4
- a user who had rtk or its hook before → Spec values 5 and 8
- the `claude.cmd` lookup is another concern → Not included
- the new test files need their lanes → Touches
- `rtk grep "gh pr merge" docs` passes: a search runs nothing, and rtk's own hook puts rtk before every grep → Spec value 7 (a search behind rtk is not read as a command)
Safety reads: security-reviewer and isolation-reviewer 13-12 at 39e684ba, 10 findings, all in how it is built
- `tar` and `rtk` by bare name, the PATH entry shared with the shim, an untested rtk behind the hook, the PATH after the install, the test's address, ask rules → Build rules a, f, c, b, h, j
- the shim's removal, a second project or version, two Claude folders, two setups at once → Build rules f, d, e, g
Measured 13-12 with rtk 1.2.1 in a temp home: an ask rule on `gh pr merge` does not stop the rewrite to `rtk gh pr merge`, and Claude Code matches its rules against the rewritten command → Spec value 6
Owner, 13-12, asked about that: "With a safety step" (the other choice was no automatic hook) → Spec value 6
Owner: agreed 13-12, values f482f17b, main a5d5a79cc

## Status

agreed 13-12. Part 1 (value 7, the guard) is merged with #921; part 2 (the other values) is #908, after it.

part 2 (#908) built: scripts/install/rtk.js (the table, install, remove), rtk-fetch.js, rtk-hook.js; the entry's command is `hookCommand` in rtk-hook.js (value 6; rule j waits for the owner and the first real run).

tests first: 0c3c66c5, 35f44440, 07c01b1d (part 1, #921)
