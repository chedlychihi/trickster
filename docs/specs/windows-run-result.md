<!-- template: spec -->
# Fix spec: the not-required Windows run always gives a result (story #699)

Goal: the Windows run of `trickster-ci` (not required) is cut by `timeout-minutes: 15` in 12 of the last 17
  runs (06-12), so its result is never known. Owner 06-12: "its optional but we need to track its result".
  After this: the run gets time to finish; ship, merge and status always say green, red, cut or missing.

## Findings (06-12, `gh run list/view --log`, runs 47543800779 to 47624559880)

- Same selection: both jobs run `check --no-post` on the same files, same lanes, same order
  (`scripts/install/ci-workflow.js:59-64`, `scripts/lanes/check.js` `checkPlan`). Ubuntu is faster, not lighter.
- Seconds per lane (runs 47616433834, 47602514015, 47609449288, 47624559880):

  | lane | Ubuntu | Windows | factor |
  |---|---|---|---|
  | docs | 1 | 12-17 | 12 |
  | dashboard | 21-29 | 150-190 | 7 |
  | codex | 23-70 | 175-230 | 7 |
  | story | 84-117 | 410-540 | 5 |
  | ship | 43-89 | 350-470 | 8 |
  | lib | 22-30 | 122 | 5 |

  Ubuntu's job: 98-214 s for 2-4 lanes, about 440 s for 9. Windows needs 5-8 times that: 35-60 min for a broad
  PR, so 15 can never hold. The cost is process starts (`one-ci-loop.md`; #709).
- Cut, not red: all 12 `cancelled` runs ended at 917-921 s; the job annotation reads `The job has exceeded the
  maximum execution time of 15m0s` (job 146002974205). None was a concurrency cancel.
- Red: lane `dashboard` is red on Windows in every run that selects it (5 of 5, 150-190 s; green on Ubuntu).
  Lane `ship` is red in one run (47624559880, 470 s), green in another (47609449288, 350 s): not every run.
  Lane `lib` red once (47602514015). No log holds the failing test: a red lane prints only `cause: lane
  dashboard, lib failed (<runner path>.json)`, a file lost with the runner. No test name can be quoted (value 9).
- Lanes after a red still run (47602514015: dashboard red, then story green, then lib red).
- The 15: a literal at `ci-workflow.js:68`, `ci-route.md:78`; no key. `required-ci-run-part-b.md` B6 (spec only,
  never built) chose 30 PR / 90 nightly with no key; this spec replaces B6.
- Today `pr-checks.js:42` prints `PR check <name>: <bucket> (not required)`; `cancel` reads the same for a
  timeout and a newer push; `gh pr checks` gives no reason. Part B's story note (B2) is spec only.
Reuse: `pr-checks.js` (`readChecks`, `report`, `nonRequired`), `ci-workflow.js` `generate`, `ci-file.js` `update`,
  `ship/ci-workflow.js` `workflowCheck`, `config-ci.js`, `story/management.js` `logEntry`, `lib/gh.js`.
  New: one small reader, `scripts/ship/ci-result.js`.

## Spec values

1. **Config** `prGate.ciTimeoutMinutes`: `{ "ubuntu": <int>, "windows": <int> }`, each 5-360 (GitHub's cap),
   keys optional, default `{ "ubuntu": 15, "windows": 60 }` (this spec's decision, owner to confirm). An
   unknown system or a non-integer: the config check refuses. `ciWaitMinutes` is unchanged.
2. **Workflow**: `generate(commit, minutes)` writes `timeout-minutes: ${{ matrix.os == 'windows-latest' &&
   60 || 15 }}` (numbers from value 1), the same for the PR run and the nightly. `update` and `setup` read the
   key; a key change rewrites the file (`Rewrote ...: commit it in a PR`) like a pin move.
3. **Judging the file** (`workflowCheck`): canonical = `generate(saved pin, base config's minutes)`; a PR that
   changes key and file together is judged with the head's bounded value (cost only). Today's literal-15 file
   is the legacy text, accepted byte for byte until the update rewrites it (as Part B B7).
4. **This repo** (dev, story #720: a dev update leaves a canonical workflow alone): this spec's decision, owner
   to confirm: the update also rewrites on dev when only the `timeout-minutes` line differs (a key change is a
   reason, a pin move still is not). Otherwise one chore PR regenerates it in the main conversation.
5. **Reading the run** (`ci-result.js`), per not-required `trickster-ci` `pull_request` entry on the PR's head:
   `green`; `red` (bucket `fail`); `cut` (`cancel` and the job annotation `exceeded the maximum execution
   time`, from `gh api repos/<r>/check-runs/<job id>/annotations`, the id is in the link); `superseded`
   (`cancel` and the run's head is not the PR's, or the annotation says a newer run replaced it); `missing` (no
   run for the head, or still running: `missing (running, not waited)`). An unreadable annotation on `cancel`
   reads `cut (reason unknown)`. Never throws; an error prints `not read (<why>)`.
6. **Lanes finished**: from `gh run view <run> --job <id> --log`, lines `<lane>: green|red (<n>s)`:
   `Windows: red (docs green 12 s, ship red 470 s, merge not finished)`. No log: the result shows without lanes.
7. **Print**: `merge`, `ship`, the train, the dev release and the status command (story #698, in flight) print
   `PR check <name>: <state> (not required) <lanes> <link>`. Never blocks: `refusal`, `waitChecks` unchanged.
   A `superseded` run is not logged: the newer run is the one read.
8. **Story log**: on `red` or `cut`, merge and ship write one `note` on the PR's story (Part B B2 form), once
   per head sha and system (key `<system> <sha7> <state>`); a second ship on the same head writes none. No
   story: the printed line only. A failed write prints `note: story log not written: <why>`. No gate reads it.
9. **A red lane names its tests** (small, same PR): `check` prints the first 5 failing test names, one per
   line, before `cause:`. Without it a red on the runner stays unexplained.

## Touches
`scripts/install/ci-workflow.js` (+6), `ci-file.js` (+4), `scripts/ship/ci-workflow.js` (+8), `config-ci.js` (+4),
`pr-checks.js` (+6), new `ci-result.js` (~60), `scripts/lanes/check.js` (+5), callers `ship.js:140`,
`merge.js`, `ci-merge.js`, `train.js`, `dev-release.js`, `dashboard/data.js`, `docs/checks.md`, `ci-route.md:78`,
`required-ci-run-part-b.md` B6, this repo's `trickster-ci.yml`.
## Alternatives
- One number (30): cut again on a broad PR. Fewer lanes on Windows: hides lanes (#705 is the fix).
- Drop Windows or `check --light` there: loses the one Windows signal (question 1).
- Read every `cancel` as a timeout: a newer push also cancels; the log would blame the wrong thing.

## Rollout

config format change (the key is optional), so no `REPAIRS` step. This repo: value 4. Out of scope: lanes as
parallel jobs (#705), fewer process starts (#709), the `dashboard` lane's red on Windows (a separate fix story,
opened once value 9 names the test), the one `ship` red (same story; a 470 s run may be a 300 s
`--test-timeout` hit, unproven).

## Contract

Green means the whole `check --no-post` of that system passed on that head; `cut` and `superseded` say nothing
about the code. Nothing makes the run required or delays a merge; no gate reads a note. Text goes through `clean`.

## Test plan

`test/windows-run-result.test.js` (fake `gh` script; temp folders with spaces and non-ASCII letters):
1. Config: default and `{ windows: 90 }` accepted; `4`, `361`, `{ mac: 5 }`, `"60"` refused.
2. `generate` default and `{ windows: 90 }`; `update` rewrites on a key change; a hand-edited file is left.
3. `workflowCheck`: base text passes; key+file change passes; one minute off refused; legacy 15 passes.
4. Merge, fake gh: Windows green, red (lanes shown), cut (annotation), superseded (head moved), missing (no
   entry, then pending): each prints its line and the merge goes on; a required red still refuses.
5. Log: red and cut write one note; a second merge or ship on the same head none; a new head one.
6. Lanes: log with `docs: green`, `ship: red`, `merge: running` shows all three; no log keeps the line.
7. `check` on a red lane prints the failing test names before `cause:`.

## Open questions for the owner

1. Keep Windows in the matrix at up to 60 min (billed about 2x)? Recommend yes until #705, then lower it.
2. Default `windows: 60`, `ubuntu: 15`? Recommend yes (35-60 min seen for a broad PR).
3. Value 4: the update rewrites on dev for a key change, or a one-off chore PR? Recommend the update path.

## Status
76a
06-12: draft; no tests, no code. Next: owner answers, spec review, tests first.
