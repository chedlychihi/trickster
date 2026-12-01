<!-- template: spec -->
# Feature spec: faster stories (story #420)

Stories take 3-4 hours, mostly review rounds and waits (owner, 01-12 night). Seen: #410 had 2 test-pass rounds and 3
fix rounds, each round finding new edges; #353's ship went red on `test/phase5b-ship.test.js:222` after every review
had approved (the reviewers ran only the affected files); the ship lane takes ~400 s with the merge-train and
phase5b-ship files near the 300 s per-test limit; Away runs one heavy job at a time. This spec makes the lanes run
before the reviews, narrows the re-reviews, lets Away run two heavy jobs and makes the 5 slowest ship-lane files faster.

## Owner decisions

Owner Q&A 01-12, 2 rounds (the story's two `decision` log entries); binding.

1. After the build, a `trickster:qa-runner` runs the changed files' lanes (`trickster check --light`) on the built
   head before any review. Red goes back to the builder as a fix round. Reviewers start only on green.
2. Re-review rounds 2+ check only their earlier findings and read only the fix diff. Anything new that is not
   must-fix goes to the story list as a step.
3. The 5 slowest ship-lane files get faster (`test/journeys/merge-train.test.js`,
   `test/journeys/merge-train-split.test.js`, `test/phase5b-ship.test.js`, `test/ship-merge.test.js`,
   `test/dev-pin-merge.test.js`): shared fixtures, fewer real git and gh spawns, same checks; target under 120 s each.
4. Away allows two heavy jobs at once (a ship and a train, or two ships).
5. The agent-start hook refuses a `card-reviewer` or `security-reviewer` on a built head with no green light-check
   run at that sha.
6. Slow tests: same checks, faster setup (a shared fixture per file, the fake gh earlier, no sleeps), plus merging
   tests that check the same behaviour twice, each removal named in the PR.
7. Away: at most 2 heavy jobs (ship, train, Codex run or collect), never two merge trains at once; after a check-lane
   timeout the next start waits for one to end.

## Behaviour

- Build done (a builder's report, a Light-mode build, a fix round): the orchestrator starts one `trickster:qa-runner`
  in the builder's worktree with one command, `trickster check --light --story <id>`. GREEN: the reviewers start.
  RED: the failing lines go back to the same builder as a fix round (notice.md "BLOCKED otherwise" rules apply
  after 2 red lane rounds in a row). In Light mode the main conversation runs the same command itself.
- The start hook enforces it (decision 5): starting a card-reviewer (any lens) or a security-reviewer on a story
  whose branch has a `built` fact, when the branch head has no green certified check or ship row, is refused (exit 2).
  Message: `Blocked: #<id> head <sha9> on <branch> has no green \`trickster check --light\` run: start
  trickster:qa-runner on it first, then the reviewers`. The refusal is a `brief-refused` problem (as the other refusals).
- Reviewers no longer run the lanes themselves: the green run is the lane evidence. They may run one named test to
  probe a hand-off claim.
- Re-review (round 2 and later, decision 2): the brief names the round, the earlier findings (the reviewer's last
  hand-off) and the range `<last reviewed sha>..<head>`. The reviewer checks each earlier finding (fixed or not) and
  reads only that diff. A new finding in the fix diff is a round finding only when it is must-fix; every other new
  point goes under `Later:` in its hand-off. The orchestrator adds each `Later:` line as a step
  (`trickster story step <id> "<line>"`), never a fix round.
- Away (decisions 4, 7): at most 2 heavy jobs at once on the machine (ship check, merge train, Codex run, Codex
  collect, a bare `trickster check`); never two merge trains at once; after a lane timed out, the next heavy start
  waits until a running one ends.
- Slow ship tests (decisions 3, 6): the same assertions, faster setup; tests that check the same behaviour twice are
  merged into one, each merge named in the PR body.

## Config keys

None. The gate has no off switch of its own: a project without lanes still gets a green row from `check --light`.

## Reuse

- `scripts/lib/runs.js` (`read`, the rows of `runs.jsonl`) for the gate's lookup; `scripts/lanes/check.js` already
  appends a row per check.
- `scripts/hooks/agent-gates.js` (`reviewersOf`, its `branchHead` pattern: `git rev-parse --verify --quiet`) and the
  refusal shape of `scripts/hooks/agents-status.js` `start` (stderr `Blocked:`, `lib.problem(... "brief-refused" ...)`).
- `scripts/lib/heavy-slot.js` (`acquireHeavy`, `tryMachineLock`, the lock folder) for the train slot and the timeout
  wait; `TRICKSTER_HEAVY_HELD` (as ship.js) so a check the train starts takes no second slot.
- `agents/qa-runner.md` as is (one command, failing lines only).
- Test fixtures: `test/helpers/ship.js`, `test/helpers/merge-train.js`, `test/helpers/merge-gate.js`,
  `test/helpers/dev-pin.js`, `copyTree` (`scripts/lib/artifacts.js`).

## Touches

- `scripts/hooks/agent-gates.js`: new `reviewRefusal(ctx, story, role, prompt)` (agents-status.js is at 228 lines);
  `scripts/hooks/agents-status.js` `start`: one call for the two reviewer roles.
- `scripts/lanes/check.js` and `scripts/lib/runs.js`: the check row gets `certified: true` when HEAD was certified.
- `scripts/lib/heavy-slot.js`: Away 2 slots, the train rule, the timeout wait; `scripts/lanes/runner.js`: a lane
  that ends with reason `timeout` writes the timeout marker; `scripts/ship/train.js`: the train takes a slot.
- `skills/orchestrate/notice.md`, `skills/orchestrate/modes.md`, `agents/card-reviewer.md`,
  `agents/security-reviewer.md`.
- The 5 test files of decision 3 and their helpers; `trickster.config.json` lane lists for new test files.

## Failure modes

- `runs.jsonl` missing or unparsable (`runs.read` sets it aside, returns no rows): no green row, the start is refused;
  the qa-runner's check writes a new row.
- The brief's branch or the built fact's branch does not resolve: the hook allows the start (no head to check), as
  every other unreadable input of this hook (it never blocks on bad input).
- A green check on uncommitted changes, or a `--lane` run: the row is not certified and does not count.
- The head moves after the green run (a fix commit, ship's sync merge): no row at the new head; the check runs again.
  A green ship row at the new head counts.
- The heavy-slot lock folder is unwritable: the timeout marker is not written; jobs keep the 2-slot rule.
- A train started while its own merge gate's lanes call `trickster check`: `TRICKSTER_HEAVY_HELD` covers it.

## Known limits

- The rows live in this clone's state folder: a check run in another clone does not count here.
- A security-reviewer spec pass on a story that already has a `built` fact on the same branch (a re-spec) is held by
  the gate until that head has a green row.
- The timeout marker is machine-wide; only Away starts honour it.
- The speed target is measured, not tested (rule `test-quality`: nothing proves speed by elapsed time).
- Older specs (`docs/specs/attended-away.md`, `docs/specs/test-quality.md`) keep their one-slot Night lines as history.

## Spec values

1. Gate roles: `card-reviewer` and `security-reviewer` only (any `Lens:`); `ux-reviewer`, `isolation-reviewer`,
   builders and project reviewers are not gated.
2. Gate applies when the started agent names one story (`storyIn`) and that story has a `built` fact. Branch: the
   brief's `card on story #<id>, branch <b>`, else the branch of the story's last `built` fact.
3. Green row: a `runs.jsonl` row with `sha` equal to the full head sha, `status: "green"`, and either
   `kind: "check"` with `certified: true`, or `kind: "ship"`. Any lane set counts (`--light`, `--all`, plain).
4. `certified: true` is written on a check row exactly when check.js saved the Status (clean tree, no `--lane`).
5. Lane-red rounds (qa-runner RED) are not reviewer rounds: they write no verdict and never count toward
   `review.fixRounds`. After 2 red lane rounds in a row, the orchestrator treats the build as BLOCKED otherwise.
6. Must-fix (decision 2): a high finding of rule `test-quality` or the card-reviewer's quality list, a missed Spec
   value, a security-reviewer must-fix, or a defect the fix diff itself introduced. All else new goes to `Later:`.
7. Re-review brief lines: `Round: <n>`, `Earlier findings: <hand-off path>`, `Range: <sha>..<sha>` (full shas).
8. Heavy slots: Light 1, every other mode 2 (`slotsOf`: the `"Night"` check is dropped; `currentMode` never returns it).
9. A merge train (`trickster merge --train`) takes a heavy slot (job `train`) in every mode, inside its merge lock,
   and sets `TRICKSTER_HEAVY_HELD`; a train start waits while any held slot's job is `train` (machine-wide).
10. Timeout marker: `heavy-timeout.json` in the lock folder, `{ at, lane, pid }`, written when a lane ends with
    reason `timeout`. While it exists and a slot is held, an Away start waits, printing once a minute: `waiting for a
    heavy-job slot (a check lane timed out at <time>; the next job starts when one ends)`. The next release of any
    slot deletes it; a marker over 2 hours old, or with no slot held, is ignored and deleted.
11. Slow tests: each of the 5 files under 120 s on this PC uncapped (the check's per-file times, `Slowest:` line),
    measured before and after and written in the PR body with each merged test named (old names, new name).
12. Allowed speed-ups: one fixture per file built once and copied per test with `copyTree` (paths inside the copy
    rewritten: the remote's `insteadOf` URL, `FAKE_GH_REMOTE`, `git worktree repair`); git calls batched; the fake gh
    set in the template; fixed waits replaced by polls. Never fewer assertions per behaviour.

## Orchestrator choices

Choices the decisions do not cover; each took the recommended option.

- A. Gate counts a green ship row too (a ship's check covers the light lanes) and any certified green check.
- B. Only certified rows count (Spec value 4): a dirty-tree green would otherwise unlock the review.
- C. No resolvable branch: allow (the hook's fail-open rule for bad input), not refuse.
- D. Gate applies only after a `built` fact, so the risky route's spec pass (no build yet) is never refused.
- E. Reviewers stop running lanes themselves; one probe test is still allowed.
- F. Lane-red rounds do not count toward the round cap; after 2 in a row, BLOCKED-otherwise handling.
- G. Later lines become steps by the orchestrator (reviewers stay read-only).
- H. The train takes a heavy slot in every mode, not only Away (machine load is the same; merge-train.md listed it
  as not built); "never two trains" is machine-wide in every mode.
- I. The timeout wait applies only in Away (decision 7's scope); the marker clears on the next release.
- J. A bare `trickster check` stays a heavy job (switch part A value 5), so a qa-runner's check takes one of the 2 slots.
- K. Part 4 has no failing-first speed test; its failing-first test is the shared-fixture helper's (copies independent).

## Test plan

Failing first, per part; temp folders with spaces and non-ASCII letters; every child stopped.

- Part 1, `test/journeys/review-gate.test.js` (lane `story`), through the hook's stdin as
  `test/phase4-tests-first.test.js` does:
  - card-reviewer start, built fact, no row → exit 2, message names head and qa-runner; a `brief-refused` problem;
  - green certified check row at the head → allowed; green ship row → allowed; a `Lens: performance` card-reviewer
    with no row → refused; security-reviewer with no row → refused;
  - a green row at an older sha, a red row at the head, an uncertified green row at the head → refused;
  - no built fact (spec pass) → allowed; ux-reviewer, isolation-reviewer, builder → never gated by it;
  - branch from the built fact when the brief names none; a branch that does not resolve → allowed;
  - `trickster check --light` on a clean tree writes `certified: true`; on a dirty tree and with `--lane`, not.
- Part 1 text, `test/faster-stories-rules.test.js` (lane `docs`): notice.md names the qa-runner's
  `check --light` before reviewers and the red fix round; card-reviewer.md no longer tells it to run the lanes.
- Part 2 text, same file: card-reviewer.md and security-reviewer.md name `Round:`, `Earlier findings:`, `Range:`,
  the must-fix rule and `Later:`; notice.md names `trickster story step <id>` for Later lines.
- Part 3, `test/heavy-slot.test.js` (lane `lib`):
  - Away gives 2 slots, Light 1 (the `Night` cases become `Away`/`Light`);
  - a second `train` waits while a train holds a slot, a ship does not;
  - Away with the timeout marker and one held slot: the next start waits and prints the line; it starts after the
    release, and the marker is gone; a 2-hour-old marker is ignored; Normal ignores the marker;
  - a lane run with `timeoutMinutes: 0.01` writes the marker (`runLane`, a sleeping node child stopped by the worker).
- Part 3 text, `test/attended-away-rules.test.js`: its `/one heavy job at a time/i` becomes
  `/at most 2 heavy jobs/i`, `/never two merge trains/i`, `/timed out/i` in modes.md.
- Part 4, `test/ship-fixture-copy.test.js` (lane `ship`): two copies of one file's template are independent (a
  commit and a push in one leave the other and the template's remote unchanged); the copy's gh calls reach its own
  fake gh file. The 5 files keep every assertion; the before/after times are the Spec value 11 evidence.

## Parts

Ordered; one green part at a time (build-in-parts), each its own PR.

1. Lanes before reviews: the start gate, the `certified` row field, notice.md and card-reviewer.md lane lines
   (decisions 1, 5). Route: risky (a hook gate): security spec pass first.
2. Narrow re-reviews: card-reviewer.md, security-reviewer.md and notice.md round-2 rules (decision 2). Route: normal.
3. Away two heavy jobs: heavy-slot.js, runner.js, train.js, modes.md and notice.md slot lines (decisions 4, 7).
   Route: normal with the `windows-process` lens (locks and child processes).
4. Faster ship tests: the 5 files and their helpers (decisions 3, 6); the 8.3 `TEMP` run (helpers change). Route: normal.

## Status

Spec ready for review (01-12, story #420; owner decisions 1-7 from 2 Q&A rounds).
