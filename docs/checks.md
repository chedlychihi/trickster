# Checks

How a change is checked from a branch to a release. Lanes are the project's own commands (`lanes` in
`trickster.config.json`). `prGate.ci` chooses who runs them for the merge: this PC (`local`, the default) or GitHub
(`github`). Merge gates and approvals: [Ship and merge](features/ship-and-merge.md).

## Main rules

1. Only commands you approved run on your PC.
2. A red check is never run again until it passes; only a failure that main already has is excused.
3. A merge waits only for the required checks on the exact commit; other runs are shown, never waited for.
4. When the settings or the changes cannot be read, more is checked, not less.
5. Heavy jobs never make your PC unusable.

## Agreed to go (28-12)

Still in the product; the removal story takes them out and deletes this list.

- The check profiles (`quick`, `standard`, `strict`, `trickster profile <name>`); a security review only for risky changes, in every project.
- The daily run that looks for why a test file is slow; the notes stay, and the test audit looks at the reason.
- `runtime.parallelLanes` (lanes side by side on this PC); GitHub's parallel jobs and the screenshot lane stay.
- The setting `builderCheck`: with `prGate.ci: github` the new or changed tests, with `local` the related tests.
- The config key `prGate.ciSystems`; the GitHub variable and `trickster profile --ci` stay.
- `runtime.shortTemp`.
- `check.replayRedOnBase`, `prGate.status`, `prGate.redLogBytes`, `tests.onFinding`, `tests.slowFileSeconds` become fixed values.
- A job time limit per profile; `prGate.ciJobMinutes` stays.

## PR checks

- `trickster check` picks lanes from the files the branch changed (`files` globs), runs each once and prints it; a
  timeout kills the process tree. `--lane <name>`: one lane. `--all`: all, no cache. `--light`: the shipping check.
  `--plan` lists them without running. Without a lane or own `prGate.localCheck`, `check`, `ship` and `merge` are red.
- A changed file no lane owns runs the `fallbackLane`. A helper under `test/helpers/` selects only lanes whose tests
  reach it; when that is not certain, the lane runs. A test that names a changed file runs too, alone (`_reads`).
- A lane with `files: []` runs only with `--all` or `--lane`; the check names it (`left out: …`). A config edit selects
  the lanes whose entry changed; a setting it does not know selects every lane.
- The PR that adds a project's first lane is proven by that lane: approve it from the PR's checkout.
- Missing dependencies stop before any lane: [dependencies](features/checks-dependencies.md).
- Lanes with one `lockGroup` run one at a time, also across ships.
- With `ui.screenshotLane`, a screen story's pages are pictured on base and branch; a page broken on the branch fails the
  check. Without a browser it is skipped and named.

### Approval

- A lane command runs only after the owner approved it (`trickster approve`, or one chat message for every command
  shown). An agent never approves. A changed command, flag or `env.pass` asks again; test file paths under `test/`
  after an approved `node --test --test-timeout=N` may change.

### A red lane

- A red `node --test <files>` lane is replayed once on the merge base, failed files only. All red there too: it passes,
  `<lane>: already red on main (base <sha9>)`. Anything else stays red (`check.replayRedOnBase`, default on). File
  names are compared, not test names.
- Never excused: main itself (`red on main itself`), `check --all` without `--no-post`, and the merge gate.
- The next check or ship runs the failed files first, and only them when nothing changed and the recorded run was
  complete. The merge gate, `--all` and `--no-post` do not use this record.
- The run saves a cause record with each failed file, its test names and its output. A lane stopped at its time limit
  reads as red, like a failing test (#1331).

### Reusing a green

- On the local route each green lane on a clean checkout is saved in this clone. Check, ship and the merge gate reuse
  it while the lane entry, its files, the manifests, the config, `.github/**`, `env.pass`, Node major and platform match.
  A red lane voids the saved greens with its key. A version-only edit keeps them. Audit and lint are never reused.
- Never reused: with `--all --no-post`, `--lane` (a `cache: true` lane can still be skipped as cached) or a dirty tree. A lane forced by an uncovered file runs, unless the tree is the
  same but for version strings. Lanes without files, the local check and screenshots need the same tree.
- Only a fully green check on a clean, committed head certifies it and posts `prGate.status` (default `local checks`).
  A run narrowed to some test files never does. GitHub runs save and reuse nothing.

## Test files

- `trickster tests run <file>…` runs named test files under the memory limit (`--name "<words>"`: only those tests).
  Exit 0 green, 1 failed, 2 nothing ran, 4 stopped. Agents are refused the plain `node --test <file>` form.
- Where GitHub checks, a whole test run on this PC is refused to agents and the main conversation (`wideRun: allow`
  lifts it for a work mode).
- A test marked `early:` in its first 5 lines reads the whole project: it runs on this PC before every push.
- `check --mechanical` runs only the cheap known reds of trickster's own repository; elsewhere each is `not applicable`.
- `check` and `ship` keep the last 20 runs of each test file. Flaky (red then green on the same content) or slow (over
  `tests.slowFileSeconds`, default 100, three runs in a row) goes as one note on the story `Punch list: tests`
  (`tests.onFinding`: `story`, `report`, `off`). It never turns a check red. A lane can name a `junit` report.
- `trickster tests why <file>` names one cause of a slow file; a daily run does it for up to three new ones. The test
  audit (skill `audit`) reports slow, flaky and redundant tests and changes none.

## Before "built"

- `work.profiles.<name>.builderCheck`: `new` (test files the branch added or changed; the default, `night`: `related`),
  `none`, `related`, `touched`, `all`. Where `prGate.ci` is not `github`, `new` and `none` act as `touched`.
- `builderCheckOn`: `pc` or `github` (`--here`: this PC once). On GitHub the check pushes to a draft PR and waits for the
  required run at that commit; exit 3 means run it again.
- The command is `trickster check --no-post --story <id>`. Lint, audit and files of other stories are checked first.
  With GitHub checks an unapproved lane is left to CI; without, it stops the check.
- A builder's "built" counts only with a green run at its commit, on a clean tree (`new`, `touched`, `all`).

## This PC

- Heavy jobs of every project share `heavySlots` (default 2), only one while the machine is loaded (`load` keys);
  `heavy` 1 holds one per session: [switches and slots](features/switches.md).
- All agents' test runs together stay under `maxMemory` (percent, default 40). A run stopped for memory or time is not
  a failing test, and is never saved as green. The user's own run is never stopped for its size.
- On a CPU-capped machine lanes get `TRICKSTER_LOAD_FACTOR=3`, and timeouts written with it follow.
- `runtime.parallelLanes` runs independent lanes side by side; a lane with `alone: true` runs by itself.

## Choosing a check profile

`trickster profile` prints the choice and its source; `trickster profile <name> [--story <id>]` sets it for the clone or
one story, `--clear` removes it. Order: story, clone, then the base config's `prGate.profiles.default`. Only the owner
chooses (Claude Code's Allow prompt); an agent may print or choose `strict`.

| Profile | Local | CI required | Review |
|---------|-------|-------------|--------|
| quick | none | linux | none |
| standard (default) | affected | linux | one |
| strict | full | linux, windows | risky: a security review |

A risky file or route, or an unread diff or base, forces `strict`. Definitions are read from the base, never the branch.

## GitHub checks

- Turn on: `prGate.ci: "github"`, then setup or `trickster update --workflow`. The generated `trickster-ci` workflow runs
  the pinned trickster, read-only, approves the checked-out lanes in its own fresh clone and runs `check --no-post`.
- Only the setup PR, with no config on its base nor on the default branch, is checked with its own config. After
  that the base picks the trickster version that judges a PR.
- The required names are `prGate.requiredChecks`. A generated run outside the list never blocks and is printed; a red
  check of another workflow does block. No other workflow may claim a required name.
- A test lane runs as parallel jobs. `lanes[].parts` (1-8) fixes their number; else job times on main decide, to stay
  under `ci.partMinutes` (3; 0 never splits). `check (<system>)` is green only when the plan and every job are.
- Systems per check (`build`, `pr`, `main`, `nightly`, `merge`): `trickster profile --ci pr=linux,windows`, no PR needed
  (GitHub variable `TRICKSTER_CI_SYSTEMS`). Default: Linux on drafts and PRs, both on main and nightly. A PR cannot
  choose its own.
- Job limit: the profile's `ci.minutes`, else `prGate.ciJobMinutes`, else 30 (Linux) and 60 (Windows). A merge waits
  `prGate.ciWaitMinutes` (30).
- A red run prints each failed file's output, every line behind `| `.
- A system that does not block can regress unseen, such as Windows-only code. A red scheduled run cannot yet be filed
  as a repair (#1454). With `--no-post` (GitHub CI), one changed file that no lane lists runs every
  lane but those with `files: []`; a version-only edit of `package.json` or `.claude-plugin/plugin.json` does not count.

## The local gate

- `trickster merge` is the only way a PR reaches the base. On the local route, and for a PR that edits its own checks, it
  runs the base's lane commands on the PR head, and refuses a red lane, a missing tests-first commit or an audit finding.
- The text lint is off by default: `lint.maxLines` and `lint.specMarker`. A file over the limit on the base passes with
  no more lines than there.
- Audits compare with the base's baselines (`.trickster-baselines/`); a raised count is a finding.
  `doctor --audit --update-baseline` only lowers or adds one. [On a branch](features/audit-on-a-branch.md).

## The release run

- A release is a commit on `stable`, not a tag on the base branch. The GitHub run on both systems checks that commit
  before `stable` and tag `v<version>` move to it. Projects change version only through `trickster update`.
- `check --all` runs every lane; only with `--no-post` or `releaseRunsAll` does it take no cached result. The workflow also runs it nightly.
