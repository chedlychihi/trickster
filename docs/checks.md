# Checks

How a change is checked from a branch to a release. The lanes are the project's own commands (`lanes` in
`trickster.config.json`); `prGate.ci` chooses the developer's machine (`local`, the default) or GitHub (`github`).

## Choosing a check profile

`trickster profile` prints the effective choice, its source and its knobs. Set a clone-wide choice with
`trickster profile strict`, or one story with `trickster profile strict --story 123`. `--clear` removes the clone's
choice; `--clear --story 123` removes only that story's override. The order is story, clone, then the base config's
`prGate.profiles.default` (`standard`). Choices live in `<trustDir>/profile.json`, next to `approvals.json`, shared
by the clone's worktrees. Old profile and decision files in the state folder are ignored, never migrated.
A story's override ends on its `merged` fact (never on the story list alone); an unknown hand-edited profile name is reported and uses the default.
`trickster profile --proof ci|local|train` and `--ci-parallel on|off` override one knob for this clone or `--story 123`.
A later profile name keeps these overrides; `--clear --proof` or `--clear --ci-parallel` removes one. Each prints its source.
`check --light`, `ship` and `merge` print one line, `profile: strict (forced: scripts/hooks/x.js) · local full · CI linux, windows · review risky · proof ci · parallel on`,
worked out by `profileAt` from the base's definitions (never the branch's; an unreadable base is strict) and the diff: a
changed file on the router's risky list, a risky route, or an unread diff gives `strict`, whatever was chosen. Today only
`review`, `local` and `ci.required` act: under `strict` `merge` and the train ask the security-reviewer's APPROVED at the PR
head (its isolation checks are part of that review). An approval stays until its subject changes (`docs/specs/path-by-risk.md`), and one refusal names every missing role, open CHANGES and red required check, and under proof `ci` also wait for the runs of `strict.ci.required` (see "The GitHub route"). `ci.runs` is only
printed: the generated workflow runs both systems. `ship` follows from a later part of `docs/specs/gates-read-profile.md`.
When `local` is `affected`, `check --light` also prints an `affected:` block after that line: the test files a scan of
imports and paths says the change reaches, with a reason each. On the local route it is a plan only; every selected lane
still runs in full. When the base's `prGate.ci` is `github`, `check --light` runs those files (`full` too; `none` runs no
lane). Such a narrowed green posts no status and is never a lane green: CI runs every lane.
The base's name comes from `origin/HEAD`, else the main checkout's config, never a worktree's branch config.

The definitions under `prGate.profiles` have these defaults; each key can be changed in the project's base config:

| Profile | Proof | Parallel | Local | CI runs | CI required | Review |
|---------|-------|----------|-------|---------|-------------|--------|
| quick | ci | off | none | linux | linux | none |
| standard | ci | on | affected | linux, windows | linux | one |
| strict | ci | on | full | linux, windows | linux, windows | risky |

The owner proof is Claude Code's Allow prompt, as for `trickster approve`. Setup and every update write `ask`
rules for the `trickster profile` verb, so every call asks, printing too, in Bash and
PowerShell, including `trickster.cmd` and node forms. The name or `--clear` must be the first argument; another
order is a usage error. Only `bin/trickster.js` runs the command; the script has no entry of its own.
There is no token or chat-decision proof. Agents can print or choose `strict`, even after a resumed call; any
retained agent call in the log still counts. File-tool edits and shell writes to `profile.json` have the same guards
as `approvals.json`; the file tools are refused by the trust file's path (also with an NTFS stream or trailing dots).
Known limits: the proof is a permission rule that matches command text, as for `approve`. `trickster "profile" quick`
matches no ask rule. A one-line `node -e` that requires the command's module, or writes `profile.json` itself, is not
asked. Shell forms such as globs, variables, .NET calls, `ln -s` or `tar -C` into the trust folder pass the text guard.
A hard link to `profile.json`, made with a shell command, can be written under its other name.
The loader that prints the base config reads the main checkout's working-tree config; gates must read the PR's base.
Each PR reads one proof: `ci` reads required runs without a local merge lane run; `local` runs every lane once at the
head being merged and reads no CI; `train` uses only `trickster merge --train` and its one full tip run (one PR is allowed).
The local route makes proof `local`, even with local `none`. Required generated CI names keep a local/train choice on
`ci`, with a printed mismatch. Forced strict raises proof only; parallel keeps the user's setting. Workflow edits force CI.

A builder's own check follows the work profile: `builderCheck` (`new`, `none`, `related`, `touched`, `all`) says how
much, `builderCheckOn` where (`pc` or `github`). The command is `trickster check --no-post --story <id>`; "built" needs it
green at the head. [Values](specs/faster-changes.md), [the GitHub wait](specs/builder-check-on-github.md).

Two more work-profile knobs (#855) steer the plan, not the checks: `planOrder` (`track`, default, or `gain`) is the path's order after ship-blockers, stories in progress and the ones others wait on;
`prepareMinutes` (0 to 1440, default 180) is how much of the path's work `story plan --path` counts as prepared before a run. `triage` (#713) is `on` (default), `ask` (the homes come in the numbered list too) or `off` (no pass, the 14-day expiry as before).

Updates write the defaults and announce that `standard` selects affected local tests instead of a full run; setting
`prGate.profiles.default` to `strict` restores the full definition. Part b1 stores choices and records effective
changes as `profile-set` facts, including knob overrides. Gates read the base's profile table and the clone/story choices.

## Per-clone switches

`trickster switch` lists the owner's switches for this clone (`localGate: on (default on)`, a `*` when not default, and
`heavySlots` as a read-only config key); `trickster switch <name> <value>` sets one, `--clear` returns it to the default.
They live in `<trustDir>/switches.json`, never in the repo; the proof, the ask and deny rules and the guards are those of
the check profile command (an agent may only print). `localGate off` (default `on`) is still printed; the profile's effective
proof chooses the merge reader. A config, workflow or risky edit still forces strict.
An unreadable diff, the workflow check, the secret scan, the review gate and the dev version commit stay. Every reader prints
`local gate: on|off`; `trickster doctor` warns after 24 h off the default. Spec: `docs/specs/local-gate-switch.md`.

Heavy jobs share `heavySlots` across every clone and project on this machine. A work profile's numeric `heavy` knob
limits its own session (the clone and all its worktrees): Light runs one heavy job, and can start beside another
session's job when the machine has room. Under load the total remains one. Checking the session and taking the slot
happen under one shared lock. Checks, ships, merge gates and Codex collection join one queue by request time;
ship rank rearranges only that clone's places. A waiter whose session is already at its limit is passed by, and dead
or unreadable wait rows are skipped, as is a row without a heartbeat for 60 s. A waiting check prints the same line as the other jobs:
`waiting for a heavy-job slot: 2nd of 3, held by check #1092 for 12 min`.
A Codex run holds no heavy slot, and its nested checks take none. At most one Codex run per project runs at a time;
`codex collect` still takes a heavy slot because it runs the job's tests here. Spec: `docs/specs/heavy-slot-sharing.md`.

## PR checks

- `trickster check` plans the lanes from the files the branch changed (a lane runs when one of its `files` globs
  matches; a `test/helpers/*.js` edit: only the lanes whose tests reach it, `docs/specs/helper-lanes.md`), runs them one attempt each under a timeout that kills the process tree, and prints each lane's result.
  `--lane <name>` runs one lane; `--all` runs every lane without the cache; `--light` is the shipping check.
- `runtime.parallelLanes` (default `false`; `true` or 1-8) runs independent lanes side by side, longest first; a lane
  with `alone: true`, the local check and the screenshot lane run by themselves afterwards. A side-by-side `node --test`
  lane gets its share of the processors. Spec: `docs/specs/parallel-lanes.md`.
- A red `node --test <files>` lane is replayed once on the merge base, its failed files only. When every failed file also
  fails there, the lane passes with `<lane>: already red on main (base <sha9>)`, `runs.jsonl` gets
  `redOnBase: [{ lane, sha, files }]`, the PR status is posted with the note in its description, and the lane is never
  saved as a reusable green. Any other outcome (a file red only on the PR, a green base, a crash, a timeout, a lane that
  is not `node --test`) keeps it red, with `<lane>: replay on main inconclusive (<why>)` when the replay did not decide.
  `check.replayRedOnBase: false` turns it off (default `true`). Spec: `docs/specs/replay-red-lane.md`.
  Two exceptions never replay (#952): a clean tree on its own merge base (main itself) prints `<lane>: red on main itself`, and `check --all` without `--no-post` prints `<lane>: red, the full check compares with nothing`; both stay red and print the failing output. Spec: `docs/specs/main-red-shows.md`.
- A red `node --test <files>` lane records its failed files in the trust folder (`rerun-failed.json`). The next check
  or ship runs them first, and alone when nothing in the repository changed and the recorded run was complete. A
  forced lane records too, but runs every file. The merge gate, `--all` and `--no-post` never read or write the record;
  the merge gate still reuses a saved green, also one from a failed-files-only rerun. Spec:
  `docs/specs/rerun-failed-tests.md`.
- On the local route, each green lane on a clean checkout is saved in this clone's `checks.json`, even when another lane fails. Check,
  ship and the merge gate reuse the newest retained green matching that lane's full entry, files, package manifests,
  `trickster.config.json`, `.github/**`,
  `env.pass`, Node major and platform. They print `reused green <lanes> of <sha>; running <lanes>` and record skipped
  rows with the source sha. A red lane voids every saved green with its key; an older record without keys reuses nothing.
- A version-only edit to `package.json` or `.claude-plugin/plugin.json` keeps lane keys unchanged. Other manifest
  edits, including plugin metadata, still invalidate them. A config change selects changed or new lane entries;
  unrecognized settings force every lane to run. The merge gate selects names from the head's changes and runs the
  base's commands.
- Approval precedes reuse. Saved greens are not reused with `--all`, `--lane` or a dirty tree. A lane forced by
  an uncovered file or an empty plan runs, except from a green whose full source with only the version strings
  blanked is identical. This rule applies in check, ship, the gate and whole-sha reuse.
  A screenshot page is a path or `{ name, path, steps }` (click, key, waitMs, at most 20; a failed step fails that page:
  red on the branch side, one line on the base side). Local-check, screenshots and lanes without files require the same tree. Content
  is checked before and after each run; only stable green results are saved. Version files themselves never force a
  lane. A behind gate's diff reuse saves no new content key for
  manifests the lane never ran on. Changed gate content saves nothing; check retains its HEAD and tree-status refusals.
  Old evidence expires at `state.retentionDays`.
- Only a fully green check on a clean, committed HEAD certifies the sha and posts through `gh` as `prGate.status`
  (default `local checks`). The same HEAD with the same lanes prints `Reused green check of <sha>`.
- After the lanes, a check with a test file over 20 s ends with one line, `Slowest: <file> <s> s, …` (the 5 slowest
  files, paths from the project root); nothing is printed when none is over 20 s.
- `check` and `ship` keep the last 20 runs of each test file (time, pass or fail, content) in the trust folder
  (`test-history.json`), from Node's runner or from a lane's `junit: "<report.xml>"`: a repository-relative `.xml` path
  git ignores, removed before each run of the lane. A file red then green on the same content is flaky; one over
  `tests.slowFileSeconds` (default 100) in 3 runs in a row is slow. `tests.onFinding` is `story` (default: a note on the
  story `Punch list: tests`), `report` (one line) or `off`; a finding is not repeated for 30 days and never changes the
  check's result. At Batch done up to three new slow files are measured in the background and the cause goes on the finding's note; `trickster tests why <file>` asks by hand and refuses a lane the owner has not approved. `--all` and `--no-post` write no history. Spec: `docs/specs/test-health.md`.
- On the local route, `trickster ship` runs the light check, pushes and opens the PR; its first red lane stops the rest.

- `prGate.ci` says where the merge gate's checks run: `local` (default) or `github`, which needs
  `prGate.requiredChecks` to hold one of `check (ubuntu-latest)`, `check (windows-latest)`: that is the default of what a merge waits for (`ciSystems.merge` below changes it); a generated run a merge does not wait for never blocks (red, cancelled or timed out). On `local` neither is listed, so neither blocks: the local check is the gate. `prGate.ciWaitMinutes` (1-120,
  default 30) bounds the wait for GitHub's checks.
- `prGate.ciSystems: { build, pr, main, nightly, merge }` (#957, each `linux`, `windows` or both) says which systems a
  draft, an open PR, the base and the nightly run on, and what a merge waits for. `trickster profile --ci
  pr=linux,windows` (the owner's) changes it without a PR, `--ci default` undoes that. Defaults and rules:
  [spec](specs/ci-systems.md).

## The GitHub route

- The workflow uses `check --no-post`: changed files against the merge-base select the lanes; no matching lane
  runs every lane, and a check with no lanes fails. `check --all --no-post` runs every lane without cache even if
  `releaseRunsAll` is false. Neither form saves green certification or reusable status evidence, posts a status,
  or prints the local certification message, including on an approved local clone.
- There is no runner trust: environment markers are never read and grant no approval, including when set by hand
  on the owner's PC. `check --no-post` requires the same clone approvals as any check; with `--story` an unapproved lane is left to CI, never run. Failed checks save their
  cause; they leave existing certification alone. No green evidence is reused or saved by `--no-post`.
  A red `--no-post` also prints the log, every line behind `| ` (test output cannot forge a workflow command), the last
  `prGate.redLogBytes` bytes (default 65536); the print survives a failed save.
- The generated workflow runs `node ../pin/bin/trickster.js approve --all` in `project/` immediately before each
  check step. It approves every lane of the checked-out config in that fresh clone, including extension lanes,
  screenshots and a custom local-check. Every command is validated before any approval is saved: one refused
  command saves none. Each lane prints its usual approval line; already approved lanes are safe to repeat.
  The same guards as `approve <lane>` apply, including the owner's Allow prompt, the agent guard and the Away hold.
- `lanes[].parts` (1 to 8, needs `testGlob`, #909): CI runs the lane as jobs `T.1of5` to `T.5of5`, part i every 5th file
  from the i-th on. The lane's approval covers its parts; a part's green is never the lane's. No parts in a serial
  profile or a local check; `check --lane T.2of5` runs one.
- Doctor hints GitHub's fork-PR setting to require approval for all outside collaborators.
- The cheap gates also run the docs size check (#910, `scripts/checks/doc-growth.js`): a changed doc over its kind's limit and more than 400 bytes longer than on the merge base, or a new `.md` outside `docs.homes`, is refused; `work.profiles.<name>.docs.growth` is `block`, `warn` or `off`. Without a merge base it prints one line and passes.
- `ship` runs the cheap gates (including secrets and tests-first), checks the PR body and protected branch, audits
  the changed files for new doc problems, then pushes and opens the PR. It runs no lane and posts no local status.
- `merge <pr>` reads the base's config, fetches the exact head, refuses conflicts or a behind branch (unless `merge.behindOk: "clean"` in the base's config finds a clean merge sharing no path, #866), and audits
  changed files with the base's baselines. It holds the merge lock while `waitChecks` polls every 15 seconds.
  Required names come from `prGate.requiredChecks`: every entry must pass and be a `trickster-ci` `pull_request`
  run linked under this repository's GitHub Actions runs. A failed check of another workflow blocks the merge;
  cancelled first runs stay pending. The generated run outside the list never blocks (printed with `(not required)`).
- Under `strict` the required names are `prGate.requiredChecks` plus the systems of `prGate.profiles.strict.ci.required`
  (default: both, within `strict.ci.runs`; `[]` adds none). A GitHub train adds them when one of its PRs is strict, each
  split half by its own PRs. A refusal for an added run ends `(strict: prGate.profiles.strict.ci.required)`. `quick` and
  `standard` wait for the list only. `update` notes a stored value that leaves a system of `runs` out.
- A missing required run refuses after two minutes; pending required runs wait up to `ciWaitMinutes`. Pending
  non-required checks do not delay the merge. A moved head refuses; rerun merge to wait for the new head.
- After waiting, merge fetches the base and head again, checks ancestry, then reads checks again on that exact head.
  Unread, missing, unknown or non-green required checks refuse. The merge uses `--match-head-commit`.
- Config, workflow and risky changes force strict. Under CI proof they read the required runs without a local lane
  run. Local proof runs every lane, reads no CI and refuses if the base moves during that run, also with `--no-wait`.
- After saving a pin with `trickster update`, set `prGate.ci` to `github` and run setup. Setup writes
  `.github/workflows/trickster-ci.yml` and adds `check (ubuntu-latest)` to `requiredChecks` only when no generated name is listed, keeping other names.
  The workflow checks out the saved trickster commit in `pin/` and the PR in `project/`, with Node 22 on both OSes,
  read-only permissions and actions pinned by commit. Approval and check steps run from `project/`, without
  rewriting workspace markers. The pin source must be publicly readable.
- Merge accepts the base's new text, frozen one-job or #705 parallel text, and saved legacy pins. A PR changing it
  must write the new fixed text and uses strict CI proof; deleting it refuses. Other workflows may
  not claim `trickster-ci` or required check names. Unread workflow trees or files refuse.
- Setup leaves an identical workflow alone, rewrites accepted generated text and refuses other text. Format 16
  migrates config without writing the workflow and names `trickster update --workflow`; absent or edited files are named
  and left alone. The closing line names the workflow only when it changed. Links and junctions in the workflow path
  refuse before writes. Commit the workflow transition in its own PR. `ship` adds/removes `trickster-serial` after the PR
  exists; step env `TRICKSTER_SERIAL` makes the plan print `["_all"]` for serial, otherwise the lane list. Push, nightly
  and by-hand runs read the base default profile's `ci.parallel`. Both shapes keep the result names and `ci-verdict`.
- A run that is not required is not a gate: the merge does not wait for it and its result never blocks. Ship and
  `merge <pr>` print it for the head: `green`, `red`, `cut` (the time limit), `cut (reason unknown)`, `missing` or `off for this check`, and
  with the last two the system's last finished result. By default the generated workflow runs Windows on pushes to main,
  nightly and by hand, not on a PR (`prGate.ciSystems`). The job limit is per system: the default profile's
  `ci.minutes.linux` / `.windows`, else `prGate.ciJobMinutes`, else 30 and 60. Ship and merge run no lane on this route, so what only the unrequired system runs (on this repo: Windows
  path, process, shim and link code, some safety tests among them) can regress and merge unseen. Running `trickster
  check` on that system first is a convention nothing checks (#673).
- On the dev channel, the version commit that only adds the version number (or that follows main merged in first, #953) carries the
  PR head's green: one wait on the PR's own head, then push and merge. Any other version commit posts no local status and calls the
  same wait for that exact new head under CI proof. Local proof gates the Version commit
  once, runs every lane, and reads no CI. GitHub CI proof never uses `checks.json` as proof.

## The local gate

- `trickster merge` is the only way a PR reaches the base branch. It checks the lanes and `trickster doctor --audit`
  on the PR head and refuses on a red lane, a missing tests-first commit or an audit finding.
- The text lint is the project's choice, off by default: `lint.maxLines` (a `.js` or `.md` file over it) and
  `lint.specMarker` (a `docs/specs/` file with no template mark). The pre-commit hook reads the checkout's config; both
  merge routes read the base's ([lint settings](specs/lint-settings.md)).
- The audits judge a PR by the base branch's baselines (`.trickster-baselines/`, one file per area: doc sizes, near
  copies, test quality, code smells): a count raised over the base's number is a finding in its file, so a PR cannot
  raise a ratchet. `doctor --audit --update-baseline` lowers a number and records a new one, never raises one.
- Code smells counted per file under `runtime.scanRoots`: `silent-catch`, `import-cycle`, `window-child` and
  `duplicate-key`. Docs hygiene has no baseline: `dead-path`, `agent-prompt` and `no-header` are findings at once.

## The release run

- Before a release, `trickster check --all` runs every lane with no cached result (`releaseRunsAll`, default true).
- The release is tagged `v<version>` on the base branch after the merge; projects pin the tag and change version only
  through `trickster update`.
- The generated GitHub workflow schedules `check --all --no-post` nightly. Release refusal based on the nightly
  result remains a separate build item in the [CI route spec](specs/ci-route.md).
- The end check (builderCheck new, touched, all, none) first runs `check --mechanical`; ship runs it only without a green row at the head.
