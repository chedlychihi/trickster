<!-- template: spec -->
# Feature spec: faster stories (story #420)

Stories take 3-4 hours, mostly review rounds and waits (owner, 01-12 night). Seen: #410 had 2 test-pass rounds and 3
fix rounds, each round finding new edges; #353's ship went red on `test/phase5b-ship.test.js:222` after every review
had approved (the reviewers ran only the affected files); the ship lane takes ~400 s with the merge-train and
phase5b-ship files near the 300 s per-test limit. Away's skill text allows one heavy job at a time, while the code
already gives Away 2 heavy slots (`scripts/lib/heavy-slot.js` `slotsOf` tests for `"Night"`, which `currentMode` never
returns). This spec makes the lanes run before the reviews, narrows the re-reviews, aligns Away's text with its 2 slots
(plus a train slot and a timeout wait) and makes the 5 slowest ship-lane files faster.
Superseded (#715): Part 1's start rule, by [reviews-beside-check.md](reviews-beside-check.md).

## Owner decisions

Owner Q&A 01-12, 2 rounds (the story's two `decision` log entries); binding. Round 1 of the spec review took every
fix of both reviews (two orchestrator `decision` entries on #420).

1. After the build, a `trickster:qa-runner` runs the changed files' lanes (`trickster check --light`) on the built
   head before any review. Red goes back to the builder as a fix round. Reviewers start only on green.
2. Re-review rounds 2+ check only their earlier findings and read only the fix diff. Anything new that is not
   must-fix goes to the story list as a step.
3. The 5 slowest ship-lane files get faster (`test/journeys/merge-train.test.js`,
   `test/journeys/merge-train-split.test.js`, `test/phase5b-ship.test.js`, `test/ship-merge.test.js`,
   `test/dev-pin-merge.test.js`): shared fixtures, fewer real git and gh spawns, same checks; target under 120 s each.
4. Away allows two heavy jobs at once (a ship and a train, or two ships). The code already does; this costs a text
   fix (modes.md, notice.md) and removing the dead `Night` branch.
5. The agent-start hook refuses a `card-reviewer` or `security-reviewer` on a built head with no green light-check
   run at that sha.
6. Slow tests: same checks, faster setup (a shared fixture per file, the fake gh earlier, no sleeps), plus merging
   tests that check the same behaviour twice, each removal named in the PR.
7. Away: at most 2 heavy jobs (ship, train, Codex run or collect), never two merge trains at once; after a check-lane
   timeout the next start waits for one to end.

## Behaviour

- Build done (a builder's report, a Light-mode build, a fix round): the orchestrator starts one `trickster:qa-runner`
  in the builder's worktree with one command, `trickster check --light --story <id>`. GREEN: the reviewers start.
  RED: the failing lines go back to the same builder as a fix round. In Light mode the main conversation runs it.
- The start hook enforces it (decision 5): a card-reviewer (any lens) or security-reviewer start on a built story
  whose head has no green entry in the clone's `checks.json` is refused (exit 2): `Blocked: #<id> head <sha9> on
  <branch> has no green \`trickster check --light\`: start trickster:qa-runner on it first, then the reviewers`. The
  refusal is a `brief-refused` problem (as the other refusals). An allowed start records the head it checked on its
  `agent-started` fact (`head`); the reviewer brief carries `Head: <full sha>` and the reviewer stops (BLOCKED) when
  the branch head differs.
- The stop hook holds the same line: on a built story, an APPROVED verdict at a sha with no green entry logs a
  finding and records no `approved` fact.
- Reviewers no longer run the lanes themselves (the green is the lane evidence); one named test may probe a claim.
- Re-review (round 2 and later, decision 2): `trickster story card brief <id> --review <role> --earlier <hand-off>`
  prints the review lines `Round:`, `Earlier findings:`, `Range:` and `Head:`. The reviewer checks each earlier
  finding and reads only that range. A new finding in the range is a round finding only when it is must-fix; every
  other new point goes under `Later:` in its hand-off. At the reviewer's stop the orchestrator adds each `Later:` line
  as a step (`trickster story step <id> "<line>"`), never a fix round.
- Away (decisions 4, 7): the text says at most 2 heavy jobs at once on the machine (ship check, merge train, Codex run,
  Codex collect, a bare `trickster check`); never two merge trains at once; after a lane timed out, the next heavy
  start waits until a running one ends.
- Slow ship tests (decisions 3, 6): measured first, then the same assertions with faster setup; tests that check the
  same behaviour twice are merged, each merge named in the PR body.

## Config keys

None. The gate has no off switch of its own; it is a workflow gate (the merge gate re-runs the base's lanes itself),
not one of the safety gates CLAUDE.md lists.

## Reuse

- `scripts/ship/status.js` (`savedShas`, `checks.json` in the trust folder: green, clean tree, no `--lane`, removed by
  a later red at the same sha through `Status.invalidate`). A branch can neither commit nor move the trust folder.
- `scripts/hooks/agent-gates.js` (`reviewersOf`, `branchHead`, `judge`, the both-refs match `[String(id), refOf(...)]`)
  and the refusal shape of `scripts/hooks/agents-status.js` `start` (stderr `Blocked:`, `lib.problem(... "brief-refused" ...)`).
- `scripts/hooks/fact-guard.js`: its subagent write refusal, extended to two more files.
- `scripts/lib/heavy-slot.js` (`acquireHeavy`, `tryMachineLock`, the lock folder); `writeText` (`scripts/lib/artifacts.js`);
  `TRICKSTER_HEAVY_HELD` as ship.js sets it.
- `scripts/story/cli-cards.js` `brief` for the review lines; `agents/qa-runner.md` as is.
- Existing re-review text: notice.md ("2 fix rounds, each re-reviewed") and card-reviewer.md (`git diff <last reviewed
  commit>..HEAD`, `Later:`): extended, not duplicated; security-reviewer.md gets the same lines.
- Test fixtures: `test/helpers/ship.js`, `test/helpers/merge-train.js`, `test/helpers/merge-gate.js` (`deadPid`),
  `test/helpers/dev-pin.js`, `copyTree`.

## Touches

- New `scripts/hooks/review-gate.js`: the trigger, the head, the green lookup; used by `agents-status.js` `start`
  (one call, the file is at 228 lines) and by `agent-gates.js` `judge` (the approval hold).
- `scripts/hooks/fact-guard.js`: a subagent command that writes `runs.jsonl` or `checks.json` is refused.
- `scripts/story/cli-cards.js` (and `scripts/story/cards.js` for the text): `brief --review <role> --earlier <path>`.
- `scripts/lib/heavy-slot.js`: `slotsOf` Light 1 else 2; the `train.json` lock; the timeout marker and its wait.
  `scripts/lanes/check.js`, `scripts/ship/ship.js`, `scripts/ship/train.js`: the slot holder writes the marker;
  `train.js` takes the slot and the train lock. `scripts/lanes/runner.js` is not changed.
- `skills/orchestrate/notice.md`, `skills/orchestrate/modes.md`, `agents/card-reviewer.md`, `agents/security-reviewer.md`.
- The 5 test files of decision 3, their helpers, a `cloneFixture` helper; `trickster.config.json` lane lists.

## Failure modes

- `checks.json` missing: no green, the start is refused (the qa-runner's check writes it).
- `checks.json` unreadable (bad JSON, EBUSY, EPERM, a folder): the gate reads it read-only (no set-aside), allows the
  start and writes a `hook-failed` fact naming the file. Only a readable file with no green at the head refuses.
- No branch can be found (none in the brief, no `agent-started` branch), or `refs/heads/<b>` does not resolve: the
  start is allowed; the judge's approval hold still applies at the stop.
- The head moves after the green (a fix commit, ship's sync merge): no green at the new head; the check runs again
  (ship's own check saves the new head's green).
- A later red check at the same sha removes the green (`Status.invalidate`): refused.
- The heavy-slot lock folder is unwritable: no marker; jobs keep the 2-slot rule.
- A train's merge gate calls `trickster check`: `TRICKSTER_HEAVY_HELD` covers it (set for the train's children only).

## Known limits

- Greens live in this clone's trust folder: a check in another clone does not count here.
- A green forged by a script file, or by the main conversation, passes the start gate; the merge gate re-runs the base's
  lanes, so it costs a review round, never a red merge.
- Gitignored files are outside "dirty", as for ship.
- A build by the main conversation outside Light mode writes no fact and is not gated.
- The hook's 15 s limit: a killed hook lets the start through (the judge's approval hold still holds).
- A security-reviewer spec pass on a story already built on that branch (a re-spec) waits for a green head.
- The timeout marker is machine-wide; only Away starts honour it. The speed target is measured, not tested (rule
  `test-quality`). Older specs (`attended-away.md`, `test-quality.md`) keep their one-slot Night lines as history.

## Spec values

1. Gate roles: `card-reviewer` and `security-reviewer` only (any `Lens:`); `ux-reviewer`, `isolation-reviewer`,
   builders and project reviewers are not gated.
2. Trigger: the start names one story (`storyIn`) and, under either ref (`<id>` or the clone ref `a-<id>`), the story
   has a `built` fact or an `agent-stopped` fact of a `builder` or `codex` role. A `tests-written` fact alone does not
   trigger it.
3. Branch, by the judge's rule: the brief's `card on story #<id>, branch <b>`, else `branchHead`'s (the story's last
   `agent-started` branch). Resolved only as `refs/heads/<b>^{commit}` (never a tag or `HEAD`), git timeout 5 s.
   Refused: `<b>` equal to `branches.base` or a protected branch; a `<b>` other than the branch of the story's last
   `built` fact that names one (`brief names <b>, built fact says <b2>`); with no `built` fact yet (triggered by a
   builder or codex stop), a `<b>` other than the story's last `agent-started` branch, with the same refusal text.
4. Green: the full head sha (40 characters, lowercase compare, never a prefix) is a key of the greens in
   `checks.json`. `review-gate.js` parses the file itself (the `greens` shape of `status.js`, then `retainLanes`),
   never through `readJson`, which moves a bad file aside. Both reads (start and stop) retry EBUSY and EPERM a few
   times. The stop's approval hold counts an unreadable file as no green: a finding, no `approved` fact.
5. Lane-red rounds (qa-runner RED) are not reviewer rounds: no verdict, never counted toward `review.fixRounds`. The
   orchestrator counts them in its note; after 2 red in a row it treats the build as BLOCKED otherwise (notice.md).
6. Must-fix (decision 2): a high finding of rule `test-quality` or the card-reviewer's quality list, a missed Spec
   value, a security-reviewer must-fix, or a defect the fix diff itself introduced. All else new goes to `Later:`.
7. The brief prints (full shas): `Round: <n>` (that role's verdicts on the story since its reset, plus 1),
   `Earlier findings: <path of --earlier>`, `Range: <that role's last verdict sha>..<head>`, `Head: <head>`.
8. Heavy slots: Light 1, every other mode 2; the `"Night"` test in `slotsOf` goes (Away already has 2).
9. A merge train takes, in order: the exclusive machine lock `train.json` in the lock folder (`tryMachineLock`: `wx`,
   a dead or reused pid taken over; the name is outside `^heavy-\d+\.json$`, so no slot count reads it), then a heavy
   slot (job `train`), then the repository's merge lock (it never waits, so no cycle); released in reverse. A second
   train waits on `train.json` holding no slot. Every mode.
10. Timeout marker: `heavy-timeout.json` in the lock folder, `{ at, lane, pid }`, written with `writeText` (temp and
    rename, replaces a link) by the slot holder (check.js `main`, ship.js, train.js) when one of its lanes ends with
    reason `timeout`; runner.js never writes it. While it exists and a live holder (tryMachineLock's rule: pid alive,
    same start) has a slot, an Away start waits, printing once a minute: `waiting for a heavy-job slot (a check lane
    timed out at <time>; the next job starts when one ends)`. The next release of any slot deletes it, the timed-out
    job's own release included: the wait covers the rest of that job's run, not a cool-down. A marker over 2 hours
    old, with an unparsable or future `at`, or bad JSON, is ignored and deleted.
11. Slow tests: Part 4 opens with a profile per file (spawns and seconds per test) written in the PR; each of the 5
    files under 120 s on this PC uncapped (the check's per-file times), before and after in the PR body with each
    merged test named (old names, new name).
12. `cloneFixture(template)` (`test/helpers/ship.js`): one fixture per file built once, copied per test with a fixed
    rewrite list, each asserted: (a) no link in the template (copyTree refuses one); (b) `git worktree repair` once per
    worktree; (c) the remote URL, `url.<remote>.insteadOf`, `FAKE_GH_REMOTE`, `FAKE_GH_FILE`; (d) the lane approvals
    for the copy's realpath in its trust folder; (e) one `git update-index --refresh` (mtimes are not copied);
    (f) an 8.3 `TEMP` run. Fallback, when the list needs more than 5 steps or the measured gain is under 30 %:
    `git clone --local` of the template (one spawn, hardlinked objects) and batched git calls. Never fewer assertions.

## Orchestrator choices

Choices the decisions do not cover; each took the recommended option (round 1 changes noted).

- A. (round 1) The gate reads `checks.json` greens, not `runs.jsonl` rows: ship's own check saves the green, so no
  ship-row rule and no new row field.
- B. (round 1) Only Status greens count: clean tree, no `--lane`, and a later red at the sha removes them.
- C. (round 1) The start is allowed only when no branch can be found or it does not resolve, never because the brief
  omitted it; the judge's approval hold covers that start.
- D. (round 1) The trigger is a built fact or a builder or codex stop, so a DONE_WITH_CONCERNS build is gated and the
  risky route's spec pass (no build yet) is not.
- E. Reviewers stop running lanes themselves; one probe test is allowed.
- F. Lane-red rounds do not count toward the round cap; after 2 in a row, BLOCKED-otherwise handling.
- G. Later lines become steps by the orchestrator at the reviewer's stop (reviewers stay read-only).
- H. (round 1) The train takes a slot and the `train.json` lock in every mode (one code path). Per repository, the
  merge lock already refuses a second train; the new lock matters across repositories.
- I. The timeout wait applies only in Away (decision 7's scope).
- J. A bare `trickster check` stays a heavy job, so a qa-runner's check takes one of the 2 slots; ship's check then
  reuses the green when HEAD is unchanged.
- K. Part 4's failing-first test is `cloneFixture`'s, not a speed test; Part 3's 2-slot test is a regression guard
  (passes today), not failing-first.

## Test plan

Failing first, per part; temp folders (and `TRICKSTER_LOCKS_DIR`) with spaces and non-ASCII letters; every child stopped.

- Part 1, `test/journeys/review-gate.test.js` (lane `story`), through the hook's stdin as
  `test/phase4-tests-first.test.js` does:
  - card-reviewer start, built fact, no green → exit 2, message names head and qa-runner; a `brief-refused` problem;
  - green in checks.json at the head → allowed, `head` on its `agent-started` fact; `Lens: performance`
    card-reviewer and security-reviewer with no green → refused;
  - forged green rows in `runs.jsonl` (a ship row and a certified check row) with no checks.json entry → refused;
  - green then a red check at the same head → refused; dirty-tree green and `--lane` green → refused; clean `--all`
    green → allowed; a green whose sha is a prefix of the head → refused;
  - brief `branch HEAD` or `branch main` with a green at main's tip → refused; a tag named like the branch → the
    branch's head is used; brief branch other than the built fact's → refused naming both;
  - no brief branch: the builder's `agent-started` branch with no green → refused; brief `branch nope` → allowed, and
    its later APPROVED at the real head with no green → a finding, no `approved` fact;
  - builder stopped DONE_WITH_CONCERNS (no built fact) → refused; built fact under `a-<id>` → refused; only a
    `tests-written` fact → allowed; ux-reviewer, isolation-reviewer, builder → never gated by it;
  - checks.json with bad JSON, or a folder → allowed and a `hook-failed` fact, the file left in place; missing → refused;
  - an APPROVED stop on a built story with checks.json unreadable → a finding, no `approved` fact;
  - a built fact under `a-<id>` and a brief naming another story id → the gate judges only the named story;
  - a builder stop and no built fact: a brief branch other than the last `agent-started` branch → refused, same text.
- Part 1, `test/journeys/story-facts-by-tool.test.js`: a subagent `echo ... >> <state>/runs.jsonl` and a write to
  `checks.json` → fact-guard exit 2; reading them stays allowed.
- Part 1 text, `test/faster-stories-rules.test.js` (lane `docs`): notice.md names the qa-runner's `check --light`
  before reviewers and the red fix round; card-reviewer.md no longer says "Run the changed files' lanes"; both
  reviewer files name the `Head:` stop.
- Part 2, `test/journeys/story.test.js`: `story card brief <id> --review card-reviewer --earlier <p>` prints `Round: 2`
  after one CHANGES verdict, `Range: <that sha>..<head>`, `Head:`, `Earlier findings: <p>`; round 1 prints `Round: 1`
  and no `Range:`.
- Part 2 text, `test/faster-stories-rules.test.js`: card-reviewer.md and security-reviewer.md name `Round:`,
  `Earlier findings:`, `Range:`, the must-fix rule and `Later:`; notice.md names `trickster story step <id>`.
- Part 3, `test/heavy-slot.test.js` (lane `lib`):
  - guard (passes today): Away gives 2 slots, Light 1 (the `Night` cases become `Away`);
  - two trains started at once in one lock folder: exactly one runs, the other prints the wait; a `train.json` of a
    dead pid (`deadPid`) is taken over; a waiting second train holds no `heavy-N.json` and a ship still runs beside
    the first train;
  - Away, marker and one live held slot: the next start waits, prints the line, starts after the release; marker gone;
  - Away, marker and a stale `heavy-1.json` of a dead pid: the start proceeds, marker deleted; a future `at`, a
    2-hour-old marker, bad JSON: ignored and deleted; Normal ignores the marker;
  - a check holding its slot whose lane times out writes the marker; `runLane` with a timeout and no slot writes none.
- Part 3 text, `test/attended-away-rules.test.js`: `/one heavy job at a time/i` becomes `/at most 2 heavy jobs/i`,
  `/never two merge trains/i`, `/timed out/i` in modes.md.
- Part 4, `test/ship-fixture-copy.test.js` (lane `ship`): two `cloneFixture` copies are independent (a commit and a
  push in one leave the other and the template's remote unchanged); each rewrite (a)-(e) asserted; the copy's gh calls
  reach its own fake gh file; a ship check in the copy is not refused as unapproved. The 5 files keep every assertion.

## Parts

Ordered; one green part at a time (build-in-parts), each its own PR.

1. Lanes before reviews: review-gate.js, the start refusal, the judge's hold, fact-guard, notice.md and reviewer lane
   lines (decisions 1, 5). Route: risky (a hook gate): the security spec pass is done (round 1).
2. Narrow re-reviews: `card brief --review`, the reviewer files' and notice.md round-2 rules (decision 2). Route: normal.
3. Away heavy jobs: modes.md and notice.md text, the dead `Night`, the train slot and lock, the timeout marker
   (decisions 4, 7). Route: normal with the `windows-process` lens (locks and child processes).
4. Faster ship tests: the profile, `cloneFixture`, the 5 files and their helpers (decisions 3, 6); the 8.3 `TEMP` run.
   Route: normal.
5. Test only what a change touches (owner 01-12): the import-map pick, ship's reuse, full lanes in the train only,
   and the #223 CPU-cap repair. Spec: [faster-stories-part5](faster-stories-part5.md) (kept apart: the 260-line limit).

## Status

Spec ready for review (01-12, story #420; owner decisions 1-7 from 2 Q&A rounds; spec review round 1 fixes applied; round 2 approved, its Later items applied).

tests first: c2f9b5381d5b72b9856477879092414751f2cf80 (part 1). Part 1 built (review-gate.js, the start refusal, the judge's hold, fact-guard, notice.md and reviewer lines); parts 2-4 open.
