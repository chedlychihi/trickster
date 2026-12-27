<!-- template: spec v3 -->
# Feature spec: test health, then the test audit (testing track part 1, #704)

Goal: in any project, trickster notices slow and flaky tests from the checks it already runs, and files them.
Who: whoever runs `trickster check` or `ship`; the audit on demand.

## The testing track

1. **Health and audit** (this spec). 2. How tests are written (test-writer and reviewer rules, from the health
data). 3. How tests are run (lanes side by side, only affected tests, fewer process starts: #706, #612, #709).

## Spec values

1. `check` and `ship` keep a history per test file in the clone's trust folder: time, passed or failed, content
   fingerprint, system. The last 20 runs per file; a file that is gone is dropped.
2. Times and failures come from Node's runner (as today) and from any runner that writes a JUnit XML report: the lane
   names it with `junit: "<path>"`. A lane with neither keeps its lane time only.
3. **Flaky**: a file red and then green with the same content fingerprint, lane command and system. No extra runs.
4. **Slow**: a file over `tests.slowFileSeconds` (default 100) in 3 runs in a row.
5. Setting `tests.onFinding`: `story` (default), `report`, `off`. With `story`, every finding goes into **one main
   story**, `Punch list: tests` (owner, 09-12), one note per file and kind with its evidence (runs, times). The check's
   green or red never changes because of a finding.
6. The check prints one line per new finding.
7. Skill `test-audit`: asked any time; offered at Batch done when the median check time grew by 25% since the last
   audit or 3 flaky files are open. It reads the history and the test files and reports: slow, flaky, redundant,
   mergeable, trimmable, each with the time saved. It changes no test.
8. Part A is values 1 to 6 and 9 to 11; part B is values 7 and 12. Each is its own PR.
9. Same content = the rerun record's key (reused), read before and after the run; if they differ nothing is recorded.
   A file is failed when listed as failed, passed only when the failure report is whole and it ran. A timeout, stop,
   cached or reused result records nothing. A CPU-capped run records pass or fail, no time.
10. JUnit: the key is the case's `file` when it is a repository file, else its `classname` (dropped after 20 runs
    unseen). The report path is a repository-relative `.xml` file (so a wrong setting never removes another ignored
    file), ignored by git (else one line, not read), not a link, size-capped (16 MB), removed before each attempt and
    read after it.
11. The punch list is an ordinary story (as `story add` makes it, never `level: main`, so no cap on main stories
    applies), created on the first finding outside the Inbox so it never expires; a done list is followed by
    a new one at the next finding. Findings are notes, never steps (a story takes 10 open steps at most). The history
    remembers each reported file and kind: it is not noted again for 30 days, also after the list is done. A finding
    counts as reported only after its line or note succeeded.
12. A command prints the offer: median of the last 10 green full runs against the median stored at the last audit
    (none yet: store it, no offer); flaky files are those in the history, whatever `tests.onFinding` says.

## Touches

**Files and callers**: new `scripts/lanes/history.js`; `scripts/lanes/check.js`, `runner.js` (`attempt` keeps the
evidence), `rerun-record.js` (key exported), `slowest.js`, `scripts/lib/config.js` (lane schema, `tests`),
`scripts/lib/migrations.js`, `trickster.config.json`, docs; new `skills/test-audit/SKILL.md`; the Batch done step of
`skills/orchestrate/batch.md`. The merge gate, `--all` and `--no-post` write no history.
**Old tests**: `test/phase2-config.test.js`, `test/journeys/slowest.test.js`, `test/red-evidence*.test.js`, `test/orchestrate-skill.test.js`.
**Lanes**: lib, unit, docs. **Build items**: 8 for part A, 3 for part B. **In flight**: none on these files.
**Reuse**: the rerun record's key, `readFails`, `readTimes`, the story store's steps, `artifacts` `withLock` and
`writeJson` (the trust folder is shared by worktrees).

## Alternatives and non-goals

Repeating new tests to find flakes: not built (owner, 09-12: no extra runs). Turning the check red for a slow or
flaky test: not built. History from CI runners: not in part A (the runner keeps nothing between runs).

## Design probe

Uncovered: a project whose checks run only on CI gathers no history (follow-up with part 3); a flaky test whose
content changes between red and green is not seen.
General form: one history of `{file, ms, ok, fingerprint, system}`; every runner is a reader that produces it.
Wins: today's discarded file times become findings; parts 2 and 3 get their evidence.
Cost: one small file per clone; no extra test time.
Changeability: a new runner format is one reader; thresholds are settings.

## Rollout

New optional keys `tests.slowFileSeconds`, `tests.onFinding`, `lanes[].junit`, with a migration step. The history file
is new: deleting it only forgets. A pinned older copy ignores it.

## Contract

`check` exit codes and today's `Slowest:` line stay. History and findings can never turn a check red: any error in
them prints one line and goes on. Story texts hold repository-relative paths only, secrets scrubbed.

Threat model: a sloppy agent or a hostile report. Classes: stale or planted report, path outside the repository or a
link, huge or broken XML, test names carrying text or secrets into a story.

## Test plan

- Journey: a temp project with a node lane: a file red then green unchanged creates the punch list with one note; a
  second check adds none; a slow file (low threshold) adds its note to the same story after 3 runs.
- JUnit: a fake lane writing a JUnit report gives the same records; a broken or missing report prints one line,
  check stays green.
- Rules: changed content is not flaky; `report` and `off`; `--all` and `--no-post` write nothing; a link as history
  file is refused.
- Part B: the skill text names value 7's report and offer conditions.

## Status

09-12: Q&A done (health first; report and file a story; flaky from red then green; audit on demand and offered; Node
and JUnit). Spec review: 5 findings folded in (values 9 to 12). Part A tests first: 9c28352d, 71c24e09; part A built. Nothing merges before release 0.1.4.
24-12: value 7, value 8 (part B) and value 12 are replaced by `docs/specs/test-audit.md` (#1300).
