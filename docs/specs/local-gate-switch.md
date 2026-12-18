<!-- template: spec -->
# Per-clone switches, first member the local merge gate (#749)

Owner decisions, 06-12 and 07-12: "i want to disable the gate, fix it then use it again, this has been blocking my
time the whole week". Then, widened: "anything else that has been blocking us in the workflow can have its settings
like this". A PR that edits `trickster.config.json` or `.github/**` falls back to the local merge gate
(`one-ci-loop.md`, `ci-route.md`): every lane runs here, and a red or slow lane blocks the very PR that would fix it.

So this is one mechanism, not a one-off: a per-clone registry of switches the owner sets with the Allow-tap proof,
the machinery of `trickster profile` (`check-profiles.md`, "Owner proof"). A switch is a value in the clone's trust
folder, never in the repo. Part 1 builds the registry and its first member, `localGate`.

## Spec values

1. **Command**: `trickster switch` lists every switch (name, value, default, a mark when not default);
   `trickster switch <name>` prints one; `trickster switch <name> <value>` sets it; `trickster switch <name> --clear`
   returns it to the default. The name is the first argument; any other order is a usage error. `bin/trickster.js`
   is the only entry (`scripts/switch/cli.js` run directly does nothing).
2. **A switch has**: `name`, `type` (`onoff` or `number` with `min` and `max`), `default`, `owner` (always true),
   `reader` (the file that reads it, listed in the registry for the doctor and the tests), `line` (the one-line
   print). One table, `scripts/lib/switches.js`, is the only place a switch is defined; the CLI, the ask rules, the
   guards, the doctor and the list all read the table.
3. **State**: `<trustDir>/switches.json` = `{ <name>: { value, at, by } }`, next to the profile and approvals files,
   shared by the clone's worktrees, written only by the command (atomic, under the lock). A value equal to the
   default deletes its key: a missing file is "all defaults".
4. **Proof**: Claude Code's own Allow prompt, as for `profile`. Setup and update write `ask` rules on the verb
   (`trickster switch:*`, the `.cmd` and `node *trickster* switch*` forms, Bash and PowerShell), never on arguments,
   so printing asks too; and a `deny` rule `Edit(**/trickster/switches.json)`. The command refuses a subagent's
   call that sets or clears; an agent may print. The caller test is `trickster profile`'s and fails closed: any agent call in the
   logged window (the project's hook call log, its last 200 calls) makes the command refuse, even the owner's and from any terminal,
   mid-orchestration; the refusal says what it reads. A main-conversation shell write of the file is not gated, as for `profile.json`: the owner's proof is the Allow tap on the verb. `fact-guard` (`scripts/hooks/fact-guard.js`) refuses the same
   call and names `switches.json` a trust file for Write and Edit (`trustFile`), with the same canonical-name rules
   (case, 8.3 names, NTFS streams, trailing dots). The shell guard (`scripts/hooks/trust-guard.js`) fails closed. One loose test over the raw call (any case): when a subagent's call mentions `switches.json`, `profile.json`, `approvals.json` or the trust folder `.git/trickster`, it is refused if it holds anything the guard cannot model (an escaped quote, `${`, `$(`, a backtick, `<(`, `>(`, a parenthesis, a brace, a here-doc). Otherwise each statement that mentions a name (split on `;`, `&&`, `||`, `&` and newlines, quotes honoured) needs every pipe stage to start with a reader (cat, type, Get-Content/gc, grep, egrep, fgrep, rg, jq, ls, dir, Get-ChildItem/gci, head, tail, Select-String/sls, wc, findstr, test, Test-Path, echo, printf, `git diff|log|show|status|commit`; `sudo`, `env`, `time`, `call` skipped), the command word read from the raw text (path, `.exe` and `Module\` cut; `cmd /c`, `powershell -Command` and `bash -c` judged by what they wrap), no `>` redirect into a name, and no writing flag (`--output`, git's `-o`, `--no-index`, `--pre`, `--ext-diff`, `--textconv`, `--exec-path`, `--open-files-in-pager`, `-OutFile`). `sed` is no reader (its `w` command writes). The name test also reads a copy without quotes, backslashes and backticks; an unterminated quote, a `#` at a word start, and a `>` to a `$`, `%` or glob target are refused beside a name. The model is a sloppy agent, not an attacker (the Allow tap and the Edit deny rule are the proof). Known limits, accepted: shell aliases and PATH tricks (`alias cat=cp`, `Set-Alias`, `./grep.bat`), a name built at run time, a script file, a `$var` path, a glob name, an 8.3 short name, `-EncodedCommand`, `tail -f` and `Get-Content -Wait` as readers (the sloppy-agent limit, as for `runs.jsonl`). `change()` in `switches.js` derives the state folder itself and refuses an agent itself, so a script that requires the module is refused too.
5. **Part 1 members**: `localGate`, type `onoff`, default `on`, readers `scripts/ship/merge.js` and
   `scripts/ship/ci-merge.js`; line `local gate: on|off`. The train is not a part 1 reader: `scripts/ship/train.js`
   (line 213) throws on `prGate.ci: "github"`; the github train is #702, so the train reads the switch in a later
   part, after #702 lands.
6. **Effect of `localGate off`** (owner, Q&A 07-12: "CI is the only gate" for lanes; off until the owner says on, no
   planned date and no rollout text): no PR runs local lanes at merge, and a PR on risky paths (hooks, ship, the
   merge gate's code, `runtime.protected`) is no exception: forced strict (`check-profiles.md`, value 6) raises the
   review, never the local lanes, while off. `CI.route` (`scripts/ship/ci-merge.js`) returns `reason` (`files`,
   `risky` or `unread`) and, with the switch off and `reason` `files` or `risky`, returns `fallback: false`. Every
   reader then follows that one answer, nothing else is edited: `merge.js:131` `gate.githubFallback` is false,
   `merge.js:78` and `139-153` take the GitHub path (`upToDate`, `auditHead`, `waitChecks`, `finalChecks`), and
   `dev-release.js:129` and `:146` make the dev version commit and wait on its checks as for any PR. The PR merges
   when every name in `prGate.requiredChecks` (Ubuntu here) is present and green on the head and no check is red; a
   missing required name waits, then refuses.
7. **Unchanged when off**: `reason` `unread` (the diff could not be read) still uses the local gate;
   `workflowCheck` (`ci-workflow.js`) still runs on a workflow edit; the secret scan (it runs in
   `scripts/checks/cheap-gates.js` and the git hooks, not in a lane), protected branches, `--no-verify` refusal,
   hooks, the pinned-copy SHA check, tests-first and the dev-channel version commit. The review gate stays exactly as
   today: the card-reviewer's and, on a risky route, the security-reviewer's verdicts at the head are not lanes, and
   the switch never reads or skips them (owner's earlier decision: secret scan, protected branches, hooks, review
   gate and version commit all stay). The base's config still judges the PR (`pickNote` stays).
8. **A PR cannot carry a switch**: state is outside every branch and read from the main checkout's trust folder; no
   config key, workflow file or PR text sets one. A PR adding a `switches` or `localGate` config key is refused by
   the config check as unknown.
9. **Failure modes**: a read that fails (missing trust folder, bad JSON, a non-object, an unknown name, a value of
   the wrong type or range, a directory or link named `switches.json`) gives the default for the failing entry, or
   every entry when the file is unreadable, and prints `<line> (switches.json unreadable: <why>)`. For `localGate`
   the default is `on`: never off by accident. For a later switch the registry rule below applies: the default is
   the safe value. A write that fails changes nothing and exits 1.
10. **Shown**: every command that reads a switch prints its one line: `local gate: on` or `local gate: off`. There
    is no `profile:` line precedent in `ship`, `check` or `doctor`: the print is new code in each reader (`ship`,
    `merge`, `check`, `status` in `scripts/story/cli-status.js`, `doctor`), through one shared helper in `switches.js`,
    and `trickster switch` prints all. When `off` took effect, `merge` adds
    `local gate: off, skipped for this PR (config, workflow or risky path); the required check decides`. The
    dashboard chip is a later part.
11. **No expiry, but loud** (owner, Q&A: off until the owner says on): an auto-expiry would put the gate back
    mid-fix, the thing the owner named. The line shows on every read, and `trickster doctor` warns, per switch not
    at its default for more than 24 h: `warning: switch <name> is <value> since <at> (<n> h; default <default>):
    trickster switch <name> --clear`. A warning never fails doctor.
12. **Fact**: every change appends `switch-set` (`by`, `name`, `from`, `to`) to `facts.jsonl` (as `profile-set`),
    shown by `merge` and `status` as one line, `last switch change: <name> <from> -> <to> at <time> by <who>` (`lastChange` in `switches.js`). The command prints what got looser, from the registry's `looser` text (for
    `localGate`: `the local merge gate no longer runs for config, workflow and risky-path PRs`) and the restore
    command.
13. **Refusal texts**: usage `trickster switch: usage: trickster switch [<name> [<value>|--clear]]`; agent
    `only the owner sets a switch: an agent may only print it (the check reads the project's hook call log, its last 200 calls, and refuses while an agent call is in it, in any terminal too)`; unknown name
    `trickster switch: unknown switch "<x>"; choose <names>`; bad value
    `trickster switch: <name> takes <on|off | a number from min to max>`; extra argument
    `trickster switch: unexpected argument "<x>"`.
14. **Migration**: none (optional state file, no config key). `REPAIRS` adds the ask and deny rules to existing
    installs.

## Registry rules

- **A switch is added only with its test and its print line.** A table row without a test row below and a `line`
  that a reader prints is refused by `doctor --audit` (every row's `reader` must call the print helper).
- **The default is the safe value.** A failed read always gives it.
- **Not switchable** (a rule, tested by a table check): the secret scan, protected branches, `--no-verify` and any
  hook bypass, the pinned-copy SHA check, the tests-first gate, and any gate CLAUDE.md or a spec names as config-key
  only (`check-profiles.md`, value 8). The table check refuses a name from this list; an extension (`extensions`)
  can never add a row.
- **A setting that is already a config key stays a config key**: `heavySlots` (`prGate`/`runtime` config, by PR)
  is not copied here; the registry's list shows it as `heavySlots: config key` with its value, read-only.
- A project-level default is a config key, not a switch; a switch is what one owner changes for one clone.

## Parts

Part 1 is size M: the print is new code in five readers, and the guard, the route and the registry are new.

| Part | Content | Reader file(s) |
|------|---------|----------------|
| 1 | registry, command, state, proof, guards (shell and file tools), print, doctor warning, `localGate` | `scripts/ship/merge.js`, `ci-merge.js` |
| 2 | `laneTimeoutMinutes`, number 1 to 120, default 30: replaces the default in `scripts/lanes/runner.js` (line 54, `?? 15`) and the literal `timeoutMinutes: 15` in `scripts/lanes/screenshots.js` (line 62); a lane's own `timeoutMinutes` and the config still win | `runner.js`, `screenshots.js` |
| 3 | `reviewRounds`, number 1 to 5, default 2: the delta-round cap | `scripts/hooks/review-gate.js` |
| 4 | `securityPass`, on or off, default on: the risky route's security pass (off only skips the extra pass; the review gate stays) | `scripts/hooks/review-gate.js` |
| 5 | `docAuditAt`, `ship` or `merge`, default `ship` once #748 lands | `scripts/ship/ship.js`, `merge.js` |
| 6 | the train reads `localGate` fresh at each member's merge, after #702 (the github train) lands | `scripts/ship/train.js` |
| 7 | dashboard chip `local gate: off` (and any non-default switch), read-only | `scripts/dashboard/` (status panel; file named when specced) |

Parts 2 to 7 are separate stories, each a table row, its reader, its tests (the pattern row below) and its line;
this spec does not build them. Part 1 builds nothing a later part has to redo.

## Touches (part 1)

`scripts/lib/switches.js` (new), `scripts/switch/cli.js` (new), `bin/trickster.js`, `scripts/ship/ci-merge.js`
(`reason`, `fallback`), `scripts/ship/merge.js` (the line, the skipped line), `scripts/ship/ship.js`,
`scripts/lanes/check.js`, `scripts/story/cli-status.js` (the line), `scripts/checks/doctor.js` (line, warning, table
audit), `scripts/hooks/fact-guard.js` (`trustFile`, agent call, shell-write matcher),
`scripts/install/plugin-settings.js` (`ASK`, `DENY`, `REPAIRS`), `docs/specs/one-ci-loop.md` (one line),
`CHANGELOG.md`. Files stay under 260 lines. It changes the merge gate and the owner proof, so it runs on the risky
chain (security and isolation review).

## Test plan

Rows marked **guard** pass before the build and pin what must not change; every other row is a failing-test target
whose first assertion is a NEW effect (named in the row), so it fails first. Fake `gh`, fake git remotes, temp
folders with spaces and non-ASCII letters.

1. Journey, github route: `localGate off`, a PR editing `trickster.config.json` with a green required check merges.
   New: the fake lane runner records zero runs, `gate.githubFallback` is false, the dev version commit is pushed.
2. Same for a PR editing `.github/workflows/*.yml`, and one editing both (zero lane runs).
3. `off`, a PR on risky paths (a hook, `scripts/ship/merge.js`): zero lane runs, no exception; its required check
   decides. New: `reason` is `risky`.
4. **Guard.** `off`, a risky PR without the card-reviewer's or the security-reviewer's verdict at the head is still
   refused by the review gate; with both it merges. The switch never changes a verdict read.
5. `off`, required check red, pending past the wait, or its name missing: refused as for any PR. New: the refusal
   is the github path's text and zero lanes ran (today the local gate would run first).
6. **Guard.** Switch on (no file): the same PRs run the local gate as today; the existing tests pass unchanged.
7. **Guard.** `off`, diff unreadable (`reason` `unread`): the local gate still runs.
8. **Guard.** `off`, a PR touching neither config, workflows nor risky paths: no change, and no skipped line.
9. **Guard.** `off`, a PR with a broken workflow edit: `workflowCheck` still refuses it.
10. **Guard.** `off`, a planted secret in the diff: the secret scan still refuses (the builder names the call site
    first; the test asserts the scan, not a lane).
11. An agent cannot set: `TRICKSTER_AGENT` set, `switch localGate off`, `on` and `--clear` refuse with the value 13
    text and leave the file unchanged; printing works. New: the command exists.
12. Fact guard, file tools: Write and Edit of `switches.json` are refused, including case, 8.3, stream and
    trailing-dot names. New: `trustFile` names `switches.json`.
13. Fact guard, shell: a subagent's call that writes `switches.json` or the profile file through `node -e`, `>`,
    `>>`, `tee`, `Set-Content`, `cp`, `mv`, a quoted or an expanded form is refused; the `trickster switch ...` verb
    (`.cmd`, `node ... switch`) too. New: shell writes of the profile file are refused, a gap today.
14. Setup and update write the ask rules (all forms) and the deny rule; an older install gets them (`REPAIRS`).
15. **Guard.** A PR cannot carry it: a PR adding a `localGate` or `switches` config key, or a `switches.json` in
    the tree, changes nothing (the config check refuses the key; the gate reads the base config and the trust
    folder only). Likely passes today; it stays so.
16. Unreadable state: bad JSON, a non-object, an unknown name, a wrong-type value, a directory named `switches.json`
    and a missing trust folder each give the default (`localGate` on), print the unreadable line, and the fallback
    runs the local gate. One bad entry does not change the other entries.
17. Line printed: `ship`, `merge`, `check`, `status`, `doctor` and the command print `local gate: on|off` exactly
    once; the skipped line only when off took effect.
18. List: `trickster switch` shows every registered switch with value, default and the non-default mark, and
    `heavySlots` read-only from config; `<name>` prints one; a bad name or value prints the value 13 texts.
19. Doctor: a switch non-default for 25 h (fake clock) warns, 23 h does not, default does not; exit stays 0.
20. Facts: a change writes one `switch-set` fact (by, name, from, to); the same value writes none; a default value
    or `--clear` deletes the key; two clones keep separate switches, two worktrees of one clone share one.
21. Registry rules: every table row has a reader that prints its line and a test row; a row named after a
    non-switchable gate is refused; an extension cannot add a row; a number outside min and max is refused.
22. Pattern for parts 2 to 7, a test per row of each later story: default behaviour unchanged; the value changes
    the reader's behaviour; unreadable state gives the default; the line is printed. The train part adds: a member
    with a config edit and `off` merges on its required check; a switch turned on between gate and merge is read
    again at the merge.

## Reuse

`withLock` and `writeJson` (`scripts/lib/artifacts.js`), `scripts/lib/profile.js` (the lock-and-write shape, fact
shape, agent refusal), `scripts/profile/cli.js` (parser, `callerAgent`), `trustDir` and `stateDir`
(`main-checkout.js`), `trustFile` and the fact guard's `profile` branch, `ASK`/`DENY` in `plugin-settings.js`,
`CI.route` and `CI.finalChecks` (the path a non-fallback PR already takes: no new gate code), `doctor.js` notes. The
profile choice itself stays as it is; moving it into the registry is not part of this story.

## Not included

- No per-story switch; no dashboard chip in part 1 (part 7); no train in part 1 (part 6).
- No switch for any gate in "Not switchable"; no expiry or auto-on, no planned date; no project-default config key.
- No fix of the local gate's slowness (a separate story); no change to what it runs when it does run.
- Not a profile: profiles say what must be green; a switch says whether one optional step runs.

## Status

07-12: specced from the owner's Q&A (rounds 1 to 3) and the spec review; widened the same day to a registry (part 1
now, parts 2 to 7 listed). Tests first: 3736ad0e (55 failing). Part 1 built: `scripts/lib/switches.js`, `scripts/switch/cli.js`, `CI.route` (`reason`, `fallback`, `skipped`), the five printed lines, the doctor warning and table audit, the fact guard (`trustFile`, shell writes, the `switch` verb), `ASK`/`DENY`/`REPAIRS`. No config migration: `switches.json` is optional trust-folder state, not config. Parts 2 to 7 are not built. 17-12 (#998): the owner also sets a switch by chat (`docs/specs/switches-from-chat.md`) or in their own terminal tab; the refusal text names both.
