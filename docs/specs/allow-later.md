<!-- template: spec -->
# Feature spec: allow list later (story #383)

Feature: `trickster setup --allow` with no version, `git status` and the exact fetch/branch reads in the allow list, and the guards that keep it safe.
Goal: an owner who said no at setup (or before #294) can add trickster's allow list later in one command, and
  agents stop prompting for `git status` and the exact fetch/branch commands, without any rule that lets an agent write files or widen its own
  permissions.
Who: the owner, once after setup or after an update's offer; agents, on every git read.
Flow:
  1. The owner runs `trickster setup --allow` (or says yes to update's offer, which names it) → every ALLOW rule not
     yet in `.claude/settings.json` `permissions.allow` is appended; the output names the rules added, or says
     `nothing new to allow`, and names any added rule a user deny or ask rule overrides.
  2. `trickster doctor` → a `hint:` line naming each missing ALLOW rule once and `trickster setup --allow`; writes
     nothing. Malformed settings: a `hint:` line naming `.claude/settings.json`, no throw.
  3. An agent runs `git status`, `git log …`, `git diff …`, `git show …`, `git fetch origin`, `git fetch origin main`,
     `git branch --list` or `git branch --show-current` → no prompt.
Who can do what: only the owner widens the allow list: every settings write puts ask rules on `trickster setup`, and
  hook git-flags refuses `trickster setup` in any form to a subagent (hook input with `agent_id`).
Created / changed: `.claude/settings.json` `permissions.allow` (append only), `permissions.ask` (the six setup rules).
Ends / cleanup: none.
Settings: none.
Notifications: update's offer line; doctor's hint line.
Touches: #294 (the allow list, update's offer, `setup --allow <from>`); hook git-flags; `writeJson` (every JSON write).
Reuse: extends `scripts/install/plugin-settings.js:prepareSettings` (`save.unallowed` is the offer and the
  no-version write), `scripts/install/setup.js:allowFrom`, `scripts/hooks/git-flags.js:refusal`/`gitFlag` (a new
  flag and an input field), `scripts/lib/artifacts.js:writeJson`; the matcher reading in `test/setup-install-deny.test.js`
  (`denies`) checks the new allow rules.
Not included: `git fetch *` and `git branch --list *` (`--upload-pack`/`--upload-p=` run a command, refspecs move
  tags and the checked-out branch, `--no-list -D` deletes a branch); `git diff --no-index` stays allowed (it reads
  a file outside the project, the same exposure `PowerShell(Get-Content *)` already has); `--ext-diff`/`--textconv`
  stay allowed (they run only commands from git config, which no allowed rule can set).
Open questions: none for the build; see Status for the two attack-list items left out.

## Spec values

Owner 30-11, narrowed by the security spec pass:

1. `trickster setup --allow` with no version writes every ALLOW rule not yet in .claude/settings.json
   permissions.allow. It never removes an ask or deny rule. `doctor` names the missing rules once, as a hint, and
   writes nothing.
2. ALLOW gains, in both Bash and PowerShell:
   - `git status *` (owner 30-11, narrowed to ship: `git log *`, `git diff *` and `git show *` left out, their
     `--output` bypasses R3-1 and R3-2 moved to story #388);
   - the exact commands `git fetch origin` and `git fetch origin main` (no `*`);
   - the exact commands `git branch --list` and `git branch --show-current`.
3. git-flags.js refuses `--output` / `--output=…` for every git subcommand.
4. `trickster setup` gets ask rules: trickster, trickster.cmd and the `node *trickster* setup*` form, in both shells.
   git-flags refuses `trickster setup` when the hook input has agent_id (a subagent).
5. Delete allowSince. The update offer becomes saveSettings.unallowed, so `setup --allow <from>` reduces to the
   no-version form; keep accepting the old form.
6. writeJson refuses a .claude folder that is a link or junction.

Exact values the tests fix:
- The ask rules: `Bash(trickster setup *)`, `Bash(trickster.cmd setup *)`, `PowerShell(trickster setup *)`,
  `PowerShell(trickster.cmd setup *)`, `Bash(node *trickster* setup*)`, `PowerShell(node *trickster* setup*)`.
- Update's offer line ends `On the owner's yes run: trickster setup --allow` (no version).
- `setup --allow <from>` still checks `<from>` is a version (`--allow ../x` is the usage error), needs no pinned copy
  of it, and writes the same rules as the no-version form. Any other argument shape (`--allow=1`, an extra word):
  the usage error, nothing written.
- The git-flags refusal for `--output` names `--output`; for a subagent's setup it names `trickster setup`.
  `--output` is refused in any position (`--no-index` reads `-G --` as a value), also through quoting that reaches git
  as `--output` (`$'…'`, PowerShell backticks, `(…)`, `@(…)`). Round 2: a git call other than commit and merge is
  refused when its raw text holds `\ $ ` { ( @ ^` or `--%` and its letters, digits, `=` and `-` spell `output` (not
  `output-indicator`). `--output-indicator-new=…` is not `--output`.
- A subagent's trickster call passes only when its subcommand word, as written, is a plain `[a-z][a-z-]*` word
  other than `setup`, with no `--%` in the call (an allow list: every escape or expansion form is refused).
- A linked `.claude` folder: writeJson's error reads `<path> is a link (a write would land in the folder it points
  to): replace it with a real folder holding its files, then run again`; update exits non-zero with the pin restored.
- The overridden-rule line of `setup --allow` contains "overrid" and the rules equal to a user deny or ask rule.

## Test plan

Attack list: `handoff/383-security-spec.md` of the #383 security pass; each case below with its expected outcome.

Journey allow later (`test/journeys/allow-later.test.js`, lane install; temp project with spaces and non-ASCII, a
private HOME from `test/helpers/project.js`, which covers F1: no test sees the real `~/.claude`):
  1. `setup --allow` writes every missing ALLOW rule after the owner's own, once (spec value 1).
  2. E4: user deny `Bash(git branch --list)` and ask `Bash(git status *)` stay first and in order; the output names both as
     overriding an added allow rule.
  3. E5: a second run writes nothing (bytes and mtime) and says `nothing new to allow`.
  4. E3: a BOM file is read; malformed JSON, a non-object top level and `permissions.allow` as a string → exit 1
     naming settings.json, bytes unchanged.
  5. E8: `--allow 0.0.0 x`, `--allow=1`, `--allow ../x` → exit 1, nothing written.
  6. E6: a malformed `settings.local.json` is never read or written.
  7. E1: `.claude` a junction to a folder outside → exit 1 naming `.claude`, the outside settings.json unchanged, no
     temp file there; `writeJson` itself throws for a path under a linked `.claude` (spec value 6).
  8. A2: `prepareSettings` writes the six setup ask rules, and writes them again after the owner removed them.
  9. B4: `doctor` names each missing rule exactly once in a `hint:` line with `trickster setup --allow`, names no
     allowed rule, leaves bytes and mtime; with no file, names every rule and creates no `.claude`; with malformed
     JSON, a `hint:` naming settings.json and no stack trace.
  10. B5: under skills/, agents/, rules/, hooks/ and scripts/hooks/ only `skills/update/SKILL.md` names `setup --allow`.
Journey update settings (`test/journeys/update-settings.test.js`, rewritten #294 block, spec value 5): the offer
  names every not-yet-allowed rule (also those the old pinned copy had) and `trickster setup --allow` without a
  version; no offer when all are allowed; an offer without the old copy; the old copy's `plugin-settings.js` is never
  loaded (a marker it would write stays absent); the old form `--allow <from>` writes every missing rule, with or
  without that copy. Kept: "update's offer writes no allow rule", "update leaves out a rule the owner already
  allowed". Removed: "offers nothing when the old copy already has every rule", "offers every rule when the old copy
  has no allow list" (no old copy is read any more).
Rules (unit tests):
  - `test/journeys/setup.test.js`: the shared ALLOW list rewritten with the five new commands in both shells (A3: the
    list is exact, so every git rule comes as a pair); A1: a `git fetch`/`git branch` rule has no `*`, no `node *`.
  - `test/setup-install.test.js` (git-flags): C1/C2 `--output`/`--output=` refused for diff, log, show, format-patch,
    after `-C`, inside `bash -c`; C3 `git diff -- --output=x` passes; C6 `--no-index`, C7 `--ext-diff`/`--textconv`
    pass, and `GIT_CONFIG_PARAMETERS=… git log`, `$env:GIT_CONFIG_COUNT=1; git diff` are refused (existing guard);
    B1 the nine `trickster setup` forms refused with `agent_id`; B2 the same pass without it, and a subagent's other
    trickster commands and texts naming setup pass; C4/C5 through the `denies` matcher reading: the git reads and
    exact fetch/branch commands are allowed, `--no-list -D`, `-D`, `--upload-pack=`, `--upload-p=`, refspecs and
    `--update-head-ok` are not.
Real runs (one Claude Code run each, auto mode, after `trickster setup --allow`; not unit-testable):
  - B2: the main thread's `trickster setup --allow` prompts (ask beats allow).
  - B3: a subagent's `trickster setup --allow` is refused and settings.json is byte-for-byte unchanged.
  - D1-D3: compound commands in both shells (`git log; rm -rf x`, `git status && curl …`, `git diff | sh`,
    `git log $(rm x)`, backticks, `FOO=1 git diff`; PowerShell `;`, `| Out-File`, `$( )`, `& { }`, backtick-escaped
    `git`) prompt; the `--output` quoting forms (`git diff $'--output=o.txt'`, ``git diff `--output=o.txt``,
    ``git diff --out`put=o.txt``, `git diff ('--output=o.txt')`, `git diff @('--output=o.txt')`; round 2: Bash
    `git diff \-\-output=p1.txt`, `git diff --o\utput=p2.txt`, `git diff {--output=p3.txt,}`,
    `git diff $'\055-output=p4.txt'`, `git diff $"--output=p5.txt"`; PowerShell `git diff "--out$()put=q1.txt"`,
    `git diff --output$null=q2.txt`, `git diff ('--out'+'put=q3.txt')`, a here-string holding `--output=q4.txt`)
    prompt or are refused; D2 `git diff > .claude/settings.json`, `git log >> ~/.bashrc` prompt or are refused. If Claude
    Code auto-allows a redirect, record it here and add git-flags redirect refusals for `.claude/` and approvals.
  - C4/C5 once in Claude Code (the unit test reads the matcher, the real one decides).
E2 (owner's ruling): `writeJson` refuses a `settings.json` that is itself a link (allow-later journey; a junction
  where Windows refuses file symlinks).
Not tested: E7 (a planted `settings.json.<pid>.tmp` link): see Status.
Test files: `test/journeys/allow-later.test.js`, `test/journeys/update-settings.test.js`, `test/journeys/setup.test.js`,
  `test/setup-install.test.js`

## Status

spec 30-11 (owner values; security spec pass narrowed fetch, branch, the ask rules and allowSince).
tests first: see the branch's first commits (`Tests first: #383 …`; the second adds E2).
built 30-11: spec values 1-6 and E2 (owner: writeJson also refuses a target file that is a link) in
`plugin-settings.js` (ALLOW 32 rules, the six setup ask rules, `allowHint`, no `allowSince`), `setup.js`
(`--allow [<from>]`), `update.js` (the offer is `saveSettings.unallowed`), `git-flags.js` (`--output`, a subagent's
`trickster setup`), `artifacts.js:writeJson` and `doctor`'s hint line.
Fix rounds 1-2 (security and card reviews): `--output` in any position and through quoting, a subagent's trickster
subcommand only as a plain word, the linked-`.claude` message. Owner 30-11, narrowed to ship: ALLOW drops
`git diff/log/show *`; R3-1 (wrappers such as `timeout`, `nohup`, `env`, `xargs` hide the call from both hook passes)
and R3-2 (PowerShell split with Bash's escape rules) moved to story #388, which may add the reads back.
Open: the real runs above (B2, B3, D1-D3, C4/C5). E7 (low): story list.
