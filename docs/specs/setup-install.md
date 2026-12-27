<!-- template: spec -->
# Feature spec: setup and install (area #19)

> Updated by #846 (`docs/specs/update-no-chore-pr.md`): the marketplace `ref` is the branch `stable` (dev: `main`), never `#v<version>`; the config holds `channel` and `minVersion` instead of `trickster`; the `claude` CLI steps add the marketplace at `#stable`.

Feature: setup and install, the area spec (#19; issue #48 and story #11 folded in), built in four parts
Goal: a project installs, updates and guards trickster from Claude Code alone, end to end. On 24-11 and 25-11 the owner
  hit every gap: a plugin update needed CLI lines from their own terminal and still left the plugin on the old
  version; an update run from a worktree removed the main checkout's install; `trickster` was "not recognized" in
  their own PowerShell; deny rules blocked commits whose message merely mentioned a flag, and any command naming the
  approvals file; setup never offered the suggested tools; nothing guarded the base branch on GitHub.
Who: the owner (setup, update, approvals, ruleset); every collaborator (update, PATH, suggested tools).
Flow:
  Part 1, safety and routine steps:
  1. An agent runs `git commit -m "… --no-verify …"` → allowed; `git commit --no-verify` or `git commit -nm x` →
     refused by hook `git-flags` (PreToolUse, Bash and PowerShell), which splits the command into git's arguments.
  2. A routine step (approve a lane, fix a fact) → the main conversation runs it in chat behind an ask rule; the owner
     clicks Allow. Skills and doctor never say "run this in your terminal" for it.
  Part 2, update from chat and PATH:
  3. `/trickster:update` → in the **main checkout**, it moves the marketplace ref, then `claude plugin marketplace
     update trickster` and `claude plugin update trickster@trickster`; if the plugin is still on the old version, the
     fallback re-registers the marketplace (`remove --scope project`, then `add` at the tag) and reinstalls at project
     scope; then `trickster update`; the owner reloads plugins (`/reload-plugins` or a new session). No terminal step.
  4. Setup's last step offers the PATH shim → on yes, `trickster.cmd` (Windows) or `trickster` (macOS/Linux) lands in
     the user's own bin folder and the folder joins the user PATH; the shim runs the nearest project's pinned copy.
  Part 3, dev channel:
  5. `trickster merge` of a green PR in a project with `channel: "dev"` → before merging, it commits the version
     bump (`package.json` and `.claude-plugin/plugin.json` to `<next>-dev.<N>`) on the PR's branch, never on the base
     branch; it merges, then creates tag `v<next>-dev.<N>` on the merge commit through `gh api`; tags are never moved.
  6. Session start or `/sync` in a `channel: dev` project sees a newer dev tag → `trickster update --latest` runs the
     update (part 2's flow) without asking. The dev pin ([dev-pin](dev-pin.md), #220): the config says `"trickster":
     "dev"`, the clone's version is `.trickster/pkg/current.json`, so no pin PR; `trickster merge` updates the main
     checkout after the tag. A `channel: release` project (the default) is offered releases only; its pin moves in a PR.
  Part 4, suggested tools, ruleset, CI check:
  7. Setup's last step and every session start ([switch-part-c](switch-part-c.md), #377) → each missing suggested tool
     with its install command as one line ("Missing tool <name>: you run <install>; trickster never runs it"); the
     owner runs installs, trickster and Claude never do. `trickster tools` lists them (✅ found, ❌ with the install).
  7b. graphify installed (just now or before) → setup offers to build the project's graph: on yes, it runs `/graphify`
     on the main checkout (the skill runs graphify through its own Python, so a Windows block on `graphify.exe` does
     not stop it), adds `graphify-out/` to `.gitignore`, and offers graphify's post-commit hook so the code graph stays
     current; `trickster doctor` notes a graph older than the last merge (`/graphify --update`). The graph lives only
     in the main checkout: a session in a worktree finds no `graphify-out/` in its own folder, so the welcome hook
     names the main checkout's graph (`graphify query … --graph <main>/graphify-out/graph.json`) and the ignore goes
     in a place every worktree reads (`.gitignore`, or `.git/info/exclude` before the setup PR merges).
  8. Setup offers the base-branch ruleset → on OK it creates it with `gh api`; doctor notes when it is missing.
  9. Setup and doctor check that the project's CI runs on pull requests and that each `prGate.requiredChecks` exists.
Who can do what: only the owner answers Allow prompts and the ruleset OK; agents never approve, tag or change the
  ruleset; the shim and the tools install only on the user's yes.
Created / changed: hook `git-flags`; `.claude/settings.json` (deny list trimmed, ask rules); the user's bin folder and
  PATH (part 2, on yes); dev tags (part 3); `trickster.config.json` `channel`; the tools list file (part 4); the
  GitHub ruleset (part 4, on OK).
Ends / cleanup: setup's PATH step removes its shim on `trickster setup --remove-shim`; a refused tool or ruleset is
  remembered in the clone's state, not the config.
Settings: `channel` (`"release"` default, or `"dev"`); `tools.suggested` (default adds `last30days`); `tools.refused`
  stays per clone.
Notifications: doctor notes (a missing ruleset, a CI check that does not exist, a missing suggested tool), never
  failures.
Touches: `scripts/lib/settings-deny.js` (rules trimmed), new `scripts/hooks/git-flags.js`, `hooks/hooks.json`; skills
  `setup`, `update`, `sync`, `triage`; `scripts/install/update.js`, `plugin-settings.js`, `setup.js`; `scripts/ship/`
  merge (the version bump and the dev tag); `scripts/claude-tools.js` and the new tools list; doctor;
  `scripts/lib/config.js`; `scripts/install/plugin-settings.js`;
  `README.md`; `docs/specs/trickster.md`.
Reuse: the PreToolUse shape of `no-python.js` and `shell-traps.js`, and `shell-traps.js`'s exported `parse`; the ask rules for `trickster approve` (#47); the
  main-checkout plugin check from #61; `update.js`'s tag check and pinned SHA check (unchanged); the existing
  `claude-tools.js` installs for rtk, uv and graphify; `gh.js` for the ruleset and the CI check.
Not included: a public npm package; auto-merge; a ruleset with required reviewers (0 approvals); tools that are
  required; Linux CI (story #9).
Open questions: none (decisions below).

## Spec values

- Hook `git-flags`: splits the command with `parse` from `scripts/hooks/shell-traps.js` (quotes, `&&`, `;`, `|`), also
  inside `bash -c "…"`, `sh -c`, `pwsh -Command` and `powershell -Command`. Global options before the subcommand
  (`-C <dir>`, `-c <k=v>`, `--git-dir`) are skipped to find it. Per subcommand it refuses:

  | Subcommand | Refused | Allowed (not a hook skip) |
  |---|---|---|
  | `commit` | `--no-verify` and any unique prefix of it (`--no-ver`), `--no-verify=…`, `-n`, `n` in a short-flag group before a value-taking flag (`-an`, `-anm x`) | `-amn` (`n` is `-m`'s value), text after `-m` / `-F` / `--message` |
  | `push` | `--no-verify` and its prefixes | `-n` (dry run) |
  | `merge`, `rebase`, `am`, `cherry-pick` | `--no-verify` and its prefixes | `-n` (no stat) |
  | `stash` | every form (bare, `push`, `pop`, `apply`, `drop`, `clear`, `-u`), for the main conversation and agents alike: the stash list is shared by every worktree. The refusal says "commit WIP on your own branch instead" | |
  | any | `-c core.hooksPath=…` (any case), `config … core.hooksPath` (a read too; the refusal names `trickster doctor --setup`), `config` removing the `core` section or renaming it or another to it (`--remove-section`, `--rename-section`, `remove-section`, `rename-section`), `config --edit` / `-e` / `edit` (prefixes and clusters too), `GIT_CONFIG_PARAMETERS` / `GIT_CONFIG_COUNT` set for the call | other sections, `core.editor` |

  A write to the approvals file means: a redirect (`>`, `>>`, `Out-File`, `Set-Content`, `Add-Content`, `tee`) or a
  `cp` / `mv` / `Copy-Item` / `Move-Item` / `rm` / `Remove-Item` whose target is that file. Reading it and a text that
  names it pass. The refusal names the flag or the target.
- Deny list after part 1: the guarded-branch push rules, the `Edit(...)` approvals rule, and the prefix rules
  `git commit --no-verify:*`, `git commit -n:*`, `git push --no-verify:*` (they guard when the plugin or pinned copy is
  not loaded and the hook is skipped). trickster no longer writes the text-matching rules (`git * --no-verify*`,
  `git commit * -n`, `git commit * -n *`, `*approvals.json*`), and no `update` takes one, or any other deny rule,
  away (#1369): a project may have written it. One an earlier setup left is removed by hand.
- Routine steps: `trickster approve <lane>` and `trickster story fact …` run in chat; the ask rules from #47 cover
  approve; skills name the chat step, never a terminal line.
- Update from chat, always run in the main checkout (from a worktree it changes directory there first; it never
  installs for a worktree's path): (1) `update.js` moves the ref in `.claude/settings.json`; (2) `claude plugin
  marketplace update trickster`, then `claude plugin update trickster@trickster`; (3) only when `claude plugin list`
  still shows the old version: `claude plugin marketplace remove trickster --scope project` (never without
  `--scope`: that removes it from every scope), `claude plugin marketplace add <owner>/<repo><ref> --scope project`,
  `claude plugin install trickster@trickster --scope project`; (4) `trickster update` from the new plugin. The `<ref>`
  is `#v<version>` (Claude Code's plugin CLI reference: `owner/repo#ref` clones pinned to that tag; `@ref` also
  works); the part's real run confirms it before merge, and the skill names it. A tag ref follows the tag's commit;
  trickster never moves a tag.
  A fake `claude` script tests the order only; the real run is the gate. Seen in the v0.1.3 real run (25-11): `claude
  plugin update --scope project` updates the first project-scope install record of the plugin, whatever folder it
  runs in, so a stale record for a worktree path takes the update. Step (2) therefore first lists the records in
  `~/.claude/plugins/installed_plugins.json` and, for each whose `projectPath` is a worktree of this repository,
  runs `claude plugin uninstall trickster@trickster --scope project` from that worktree, then restores that
  worktree's tracked `.claude/settings.json` (`git checkout -- .claude/settings.json`).
- PATH shim: `%USERPROFILE%\.trickster\bin\trickster.cmd` (Windows), `~/.trickster/bin/trickster` (others); it finds
  the nearest `trickster.config.json` upward and runs `<state>/pkg/v<pin>/bin/trickster.js`; outside a project it says
  so. The user PATH is changed only on yes. Windows: the user `Path` value under `HKCU\Environment`, kept as
  `REG_EXPAND_SZ`, the folder appended once, then a settings-change broadcast; never `setx` (it cuts at 1024
  characters) and never the machine Path. When the shim file is in that folder, `trickster update` re-copies the runner
  (Windows: `trickster-shim-win.js`, and rewrites `trickster.cmd`; others: `trickster-shim.js`): no PATH change, no
  question, nothing created when there is no shim (#275, owner 28-11). Doctor notes a runner whose bytes differ from
  the package's `shim-run.js`, on Windows also a changed `trickster.cmd`, naming its path and `trickster setup --shim`;
  a note, the exit code unchanged. In a project pinned to an older version, that advice writes the old launcher back
  (spec long-text-on-windows, Rollout).
- Lows built with part 2 (owner 25-11; issues #59 and #31): (a) `scripts/checks/setup.js` main-checkout line: a
  plugin enabled at user scope is a warning naming the project install still needed, never a fail; (b) the unused
  `{ REPAIRS = [] }` defaults in `scripts/install/plugin-settings.js` and `update.js` removed; (c) the settings
  REPAIRS step in `scripts/lib/migrations.js` without no-op `notice`/`config` parts (optional in the step shape); (d) `test/journeys/setup.test.js:80` spacing; (e) `validateConfig` refuses a
  `devEnv.worktreeRoot` inside `state.dir` (its links would make every update's backup fail), naming the key; (f)
  `scripts/install/source.js` runs git with `-c protocol.ext.allow=never`; (g) `update.js`: putting the old copy back
  failing gives one error naming the aside folder, never a raw stack.
- Dev channel: version `<next>-dev.<N>`, `<next>` the patch after the latest release, `N` one past the highest
  `v<next>-dev.*` tag. `trickster merge` commits the bump of `package.json` and `.claude-plugin/plugin.json` on the
  PR's branch (one commit, "Version <v>", pushed only after the merge gate is green on it: a red gate pushes nothing,
  #278; that gate reuses the PR head's green lanes, #229), waits for its checks, merges, then creates the tag with `gh api
  repos/<r>/git/refs`; a 422 (the tag exists: another merge won) stops with that message, the merge kept and the
  next merge taking `N+1`. `update.js`'s check that the tag's versions equal its name holds unchanged. A `release`
  project never moves to a dev tag; semver order (`0.1.3-dev.2` < `0.1.3`). Only a project that publishes dev versions
  releases (#764): its base has `.claude-plugin/plugin.json` and origin has a `v<x.y.z>-dev.<N>` tag; any other `dev`
  project merges with no Version commit, tag or dev-pin update. A new plugin makes its first dev tag by hand.
- Tools list (replaced by [switch-part-c](switch-part-c.md) Spec values 3, config FORMAT 7): `tools.suggested` is a
  list of `{ name, install }` (`install` optional, one line of at most 200 characters, only printed, read from the
  config at origin/<base>); the default is the six names of issue #48 without installs. No `tools/suggested.json`.
- Ruleset: named `trickster: <base>`, found by name before creating (a re-run changes nothing); target the base
  branch; rules `deletion`, `non_fast_forward`, `pull_request` (0 approvals), `required_status_checks`
  (`prGate.status`, plus `prGate.requiredChecks`); bypass actor: the repository admin role (the owner's hotfix path).
  A 403 (a private repository without a plan that has rulesets) is a doctor note naming why, never a failure.
- CI check: a workflow under `.github/workflows/` with a `pull_request` trigger, and each required check seen on the
  last merged PR; otherwise a doctor note naming it.

## Test plan

Part 1 (`test/setup-install.test.js`; the deny list: `test/setup-install-deny.test.js`): passes: `git commit -m "x
  --no-verify"`, `git commit -amn` (message `n`), `git push -n`, `git merge -n`, reading the approvals file, a story
  text naming it. Refused, naming the flag:
  `git commit --no-verify`, `--no-ver`, `--no-verify=1`, `git commit -n`, `-anm x`, `git -C dir commit -n`,
  `bash -c "git commit -n"`, `git -c core.HooksPath=/x commit`, `GIT_CONFIG_COUNT=1 git commit`, `git push
  --no-verify`; a redirect or `Copy-Item` onto the approvals file. An update only adds settings rules: every deny rule
  already there stays (#1369; a second run changes nothing). No pin loaded (the hook skipped): `git commit -n` is
  still refused by the kept prefix deny rule. `git stash` in every form (bare, `push -u`, `pop`, `apply`, `drop`,
  `clear`), also behind `git -C dir`, is refused in Bash and PowerShell, the message naming "commit WIP on your own
  branch instead" (owner decision 25-11).
Part 2 (`test/setup-install.test.js`, fake `claude` script): from a worktree, the lines run in the main checkout in
  order: update first; the remove/add/install fallback only when the version did not move; `remove` always carries
  `--scope project`; then `trickster update`. The shim runs the pinned copy of the nearest project; outside a project
  it says so; the PATH change only on yes, once, kept expandable (a fake registry); update re-copies a stale runner
  without reading the Path, and doctor notes one (`test/setup-install-part2.test.js`). The marketplace add line carries
  `#v<version>`; a stale worktree install record is uninstalled from its worktree first. Lows: a user-scope plugin
  gives the setup warning, not a fail; a `worktreeRoot` inside the state
  folder is refused naming it; the source's git calls carry `protocol.ext.allow=never`; a failed restore of the old
  copy names the aside folder.
Part 3 (`test/setup-install.test.js`, a bare remote, fake `gh`): a merge in a `dev` project commits "Version
  0.1.3-dev.1" on the PR branch (never on the base), merges and tags `v0.1.3-dev.1`; the next is `-dev.2`; the tag
  call answering 422 (two merges racing) stops with that message and leaves the merge; `update` pins a `-dev` tag;
  a `release` project gets no bump and no tag and is never moved to a dev tag; sync in a `dev` project with a newer
  tag starts the update.
Part 4 (`test/setup-install.test.js`, fake `gh`): the missing tools and their installs: `test/switch-part-c-tools.test.js`
  and `test/switch-part-c-setup.test.js` (#377, never run); graphify present → the graph step offered, on yes
  `graphify-out/` joins `.gitignore` once, on no nothing changes, and doctor notes a graph older than the last merge;
  the ruleset created on OK with the four rules, the status
  name from `prGate.status` and the admin bypass; a re-run finds it and creates nothing; a 403 gives the doctor
  note; doctor notes a missing ruleset and a required check never seen.
Rules (unit tests): the argv splitter (quotes, separators, combined flags); config `channel`; the tools list shape; the
  dev version order (`0.1.3-dev.2` < `0.1.3`).
Hook unwrap (#388, `test/hook-unwrap.test.js`; owner Q&A 01-12): one shared `unwrap(words)` in
  `scripts/hooks/git-flags-parse.js`, used by both hook passes, strips Claude Code's wrappers in a loop: `time` (-p),
  `nohup`, `timeout` (its options, then the duration), `nice` (-n N), `env` (its flags and VAR=val words, whose config
  overrides still count), `stdbuf` (-i/-o/-e), `command` (`xargs` is a runner since #391: git-flags-nested.md). Each wrapper alone and nested is
  refused like the bare call (a hook skip, a subagent's `trickster setup`, `--output` as raw text); a wrapper's name as
  data stays allowed. Splitting knows the tool: PowerShell escapes with the backtick and `''` in single quotes, never
  the backslash (`"C:\x\"` ends the string, `C:\x\;` splits at `;`); Bash is unchanged. Security review fixes:
  an escaped line break (a continuation, CRLF too) reads as nothing; timeout's duration is one word whatever its form
  (`inf`, `+1`, `' 1'`); no or an unknown `tool_name` is read both ways, refused if either refuses; the raw-text pass
  skips `exec` and `sudo`; a hook-guarded git subcommand (commit, push, merge, rebase, am, cherry-pick) behind `xargs`
  is refused, since xargs appends words from stdin. Round 2 (#391): a Bash continuation inside double quotes reads
  as nothing; odd input is refused, not guessed: a wrapper or runner option not exactly known (abbreviated: `--k`,
  `--adj`, `-comp`; a short cluster holding a value option: `-vk`, `-0n`, `sudo -Eu`) is read both ways, taking the
  next word and taking none, and refused if either reading refuses (round 4; past 64 readings the call is refused),
  and a git subcommand or guarded flag name written
  with an escape (`\` or a backtick) is refused; env's lone `-` is skipped, and env `-a`/`--argv0`/`-P` and xargs
  `-J`/`-R` take a value; a wrapper given by path, escaped or as `.exe` is unwrapped; `xargs git` with no subcommand,
  with `config`, with a subcommand that is not a plain word, or with a git word holding xargs' `-I`/`-i`/`--replace`
  string is refused (`xargs git status`, `xargs -I{} git log {}`, `xargs -0I{} git log -- {}` stay allowed); a shell
  under xargs is refused when stdin can reach its script (no `-c` script, or one holding git or a replace string); a
  lone CR ends a statement and NBSP, the Unicode spaces, FF, VT, U+2028 and U+0085 are blanks for PowerShell; Bash
  keeps them inside the word, and its reading with them as blanks is judged too.
Test files: `test/setup-install.test.js`, `test/setup-install-deny.test.js`, `test/hook-unwrap.test.js`
The real run: per part, through Claude Code in a fresh repo (setup, update from chat, PATH in your own PowerShell, the
  dev tag on this repo, a suggested tool installed).

## Status

Re-specced 25-11 with the owner (two Q&A rounds): all eight items, hook argv parsing, dev tags by `trickster merge`,
update at sync for `dev`, the PATH shim, setup creates the ruleset. Order: part 1 safety, part 2 update and PATH,
part 3 dev channel, part 4 tools, ruleset and CI. Spec review applied 25-11: the settings repair and kept prefix
deny rules, a per-subcommand flag table, the real plugin CLI lines with the fallback, the dev version bumped on the PR
branch and tagged through `gh api`, ruleset, tools-list and PATH details.
Part 1 implemented: `git-flags` parses git arguments and shell write targets; an update only adds settings
rules and takes no deny rule away (#1369). Routine approvals and fact fixes already run in
chat. Automated verification accompanies the build; the orchestrator's real Claude Code run remains open.
Part 2 built (25-11): `trickster update --from-chat <version>` runs the update lines (`scripts/install/plugin-update.js`);
`trickster setup --shim | --remove-shim` (`scripts/install/shim.js`; a copied `shim-run.js` runs the nearest project's
pinned copy; macOS/Linux write the shim file only and print the one profile line, no profile is edited); lows a-g done
(d was the test spacing). Automated tests use a fake `claude` and a fake registry; the real run (the `#v<version>` ref,
update from chat with a stale worktree record, PATH in the owner's PowerShell) remains open.
#275 built (28-11): `refreshShim` (`scripts/install/shim.js`) runs at the end of `trickster update`, never touching
the user Path; doctor's `shimNote` flags a stale runner (`test/setup-install-part2.test.js`). `test/helpers/project.js`
gives each test process a private temp HOME/USERPROFILE, so no test run refreshes or reads the real shim
(`test/private-home.test.js`).
Part 3 built (26-11): config `channel` (`release` default, `dev`; an optional key with a default, so no migration
step); `scripts/lib/dev-version.js` (`compareVersions`, `nextDevVersion`, `newestFor`); `trickster merge` in a `dev`
project commits the bump on the PR's branch with git plumbing (`scripts/ship/dev-release.js`), certifies that head
itself (merge gate on the unpushed commit, pushed only when green (#278), the `prGate.status` posted, `gh pr checks`
waited for), merges and tags through `gh api`; a merge re-run on its own "Version" head reuses it; `trickster update`
refuses a dev version in a `release` project; the `sync` and `update` skills name the channel (no session-start
check: none exists for releases either). The real run (the dev tag on this repo) remains open.
Part 4: the suggested tools are built by #377 (switch-part-c.md: `{ name, install }`, `trickster tools`, the session
start line); the graph step, ruleset and CI check are not built; tests first.
#294 built (28-11): `ALLOW` in `scripts/install/plugin-settings.js` (22 rules; no rtk, no `node --test *` and no
`git fetch`: both run arbitrary code); `setup --detect` names the unallowed ones (`allow`), `extras.allow` writes them;
`trickster update` prints one `offer:` line and writes nothing; `setup --allow <from>` writes them
(`test/journeys/setup.test.js`, `test/journeys/update-settings.test.js`). The real run through Claude Code remains open.
#383 (docs/specs/allow-later.md) replaced the version-based offer: the offer names every rule not yet allowed, no
pinned copy is read, `setup --allow` takes no version (the old form still works), `doctor` prints a `hint:` line, and
ALLOW gains `git status *` and the exact fetch/branch commands (32 rules; owner 30-11: no diff/log/show, story #388).
#388 tests first: commit "Tests first: #388 hook unwrap (failing)" (`test/hook-unwrap.test.js`, 9 failing).
#388 built (01-12): `unwrap(words)` in `scripts/hooks/git-flags-parse.js` serves both passes; `parse` (shell-traps),
`rawCalls` and `plain` take the hook's `tool_name`: PowerShell escapes with the backtick only. The real run remains open.
#391 tests first: commit "Tests first: #391 git-flags bypasses (failing)" (`test/hook-unwrap.test.js`, 7 failing).
#391 built (01-12): `pastOptions` and `xargsReplace` in `scripts/hooks/git-flags-parse.js`; the hook normalizes a lone
CR and the Unicode blanks before both passes. Still open on #391: command substitution in double quotes or backticks,
`$F` expansion, `bash -c '… "$@"' _ --no-verify`, `eval`, `setsid`/`doas`, `env -S`, `xargs trickster`, a git read
given `--output` from stdin through xargs, and a BSD `xargs -J` replace string that is a plain word.
#391 round 4 tests first: commit "Tests first: #391 round 4 …" (`test/hook-unwrap.test.js`, 5 failing). Built: an
unclear wrapper option is read both ways (forks, cap 64), Bash keeps odd blanks and a lone CR in the word, a shell
script under xargs that stdin can reach is refused, and `-0I{}` gives `{}`; `writeTarget` moved to
`git-flags-parse.js`. Also open: `xargs env` / `xargs timeout 5` with the command from stdin.
