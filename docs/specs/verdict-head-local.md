<!-- template: spec v3 -->
# Verdict head read locally first (#858)

Goal: a reviewer's APPROVED is no longer dropped because the PR head read is slower than the hook's bound. The
agent-stop hook (`liveHead` in `scripts/hooks/agent-gates.js`) reads the PR head at Waiting merge (#410) from GitHub
under `readMs()` (8 s, env `TRICKSTER_REVIEW_READ_MS`, `scripts/hooks/review-reads.js`). Under load that call takes
about 22 s on this PC, so the read fails, the APPROVED returns no fact (#854 made the drop visible as a finding) and
the reviewer is run again. The PR head is also in git: a quick fetch of the branch plus a rev-parse answers in about a
second.

## Spec values

Owner answers 09-12.

1. Local first: `liveHead` fetches the story branch from origin with an argument array, bounded by `readMs()`:
   `git fetch --no-tags --quiet origin +refs/heads/<branch>:refs/remotes/origin/<branch>`, then
   `git rev-parse --verify --quiet refs/remotes/origin/<branch>^{commit}`. Exit 0 and a 40-hex answer: that is the head,
   with no GitHub call. `<branch>` is the branch of the brief (same name check as `headOf`).
2. Fallback: a fetch that fails or is cut, a missing ref, or an answer that is not 40-hex: the GitHub read as today
   (`gh pr view`), with a bound of 30 s instead of 8 s (`ghReadMs()`, default 30000; the same env key
   `TRICKSTER_REVIEW_READ_MS` sets both bounds, so one key stays the test seam). The old ref is never used after a failed fetch.
3. Retry: a read that fails both ways is retried once after a 2 s wait, for the local read only (GitHub just timed out;
   a second 30 s is not spent). If it still fails: no approval recorded, as today, and #854's finding stays; its text
   now names the cause: `GitHub could not be read for PR #<n> (fetch: <why>; gh: <why>, tried twice): no approval
   recorded, report again when gh answers`. The stderr line carries the same causes. No new channel.
4. Hook deadline: the stop hook's limit is 60 s (`hooks/hooks.json`). Reads in one stop share a deadline of 55 s
   from the stop's start; `budget()` (`review-reads.js`) gives what is left, so the settle step's reads shrink instead of
   overrunning. Worst case on the failing path: 8 + 30 + 2 + 8 = 48 s before settle; settle then gets what remains.
5. Threat model: a sloppy agent recording an approval for a head that is not the PR's live head. Bug classes: a stale
   local ref accepted; the ref of another branch; a fork PR; a fetch that fails open; the head moving between read and record.
6. Unchanged: the sha must equal the live PR head, in full (40 chars, #392); GitHub down and no local answer approves
   nothing; CHANGES and BLOCKED keep their fail-closed fact; CHANGES needs at least one must-fix finding; a non-reviewer's
   verdict is never a verdict; an APPROVED counts only after `settle` reads the PR open at that sha with its checks green.
7. State and fork limits: the local read cannot see the PR's state or its head repo.
   - State: for card and security approvals `settle` still reads the PR (`githubGreen`: open, head equals sha) before it
     writes the approved fact. A lensed or other-role verdict fact at a merged PR's kept branch head is recorded; that is
     harmless (the story is done, no approval follows).
   - Fork: trickster's ship command pushes the story branch to origin and opens the PR from it. A PR from a fork has a
     head that origin's branch of the same name does not hold, so the reviewer's sha differs and the verdict is refused as
     today ("its sha is not the head").
   - Head moved between read and record: unchanged: one read per stop, recorded under the store lock, `settle` reads again.

## Touches

`scripts/hooks/agent-gates.js` (`liveHead`, the gh-down branch of `verdictOf`: cause text and the retry),
`scripts/hooks/review-reads.js` (`ghReadMs`, the shared 55 s deadline in `budget`), `scripts/hooks/review-gate.js`
(re-export). Read, not changed: `review-settle.js` (`githubGreen` keeps its own PR read, now cut by the shared
deadline), `scripts/story/facts.js` (no fact shape change). Tests: `test/journeys/verdict-head-local.test.js` (new, lane
entry in `trickster.config.json`); `hook-timeouts-late.test.js` C5 and R1 and `review-release-github.test.js` set the
env seam and keep passing; any that pin 8 s for the GitHub read are changed and named in the report as a spec miss.
In-flight overlaps: no open PR touches these files (only #350, setup links). Merged #854
(`docs/specs/dropped-verdicts.md`) is the base; `fix/a-755-verdict-report-text` is merged.

## Alternatives and non-goals

- Raise only the GitHub bound to 30 s: every drop under load still costs 30 s of hook time; the fetch is the fast path.
- Approve at the local branch head without a fetch: a stale ref accepted; never done.
- Retry the GitHub read twice: the hook limit is 60 s; not done.
- Reading the PR state or head repo locally: not possible from git; `settle` and the ship command keep that.

## Design probe

Uncovered: a PR whose head branch was renamed, or a fork PR whose branch name matches an origin branch; both end refused.
General form: every verdict-head read tries the cheapest source that cannot be stale, then the authoritative one.
Wins: no dropped APPROVED and no re-run reviewer from a slow GitHub; an outage still approves nothing it should not.
Cost: one fetch per late reviewer stop (about a second); a few more lines in `liveHead`.
Changeability: both bounds come from one key (`TRICKSTER_REVIEW_READ_MS`); the order is one function.

## Rollout

No config or state format change. The 30 s GitHub bound and the 55 s deadline are code defaults.

## Contract

`liveHead(ctx, number, branch)` returns `{ head, branch, state }` or `{ failed: "<causes>" }`: `state` is `null` on the
local path, the real state from GitHub otherwise. A caller treats `null` as unknown, never as a refusal. Every path ends
in a verdict fact at a sha equal to the read head, a fail-closed CHANGES fact, or the #854 finding naming the cause.
Never: an approval from a ref the fetch did not just update; a second GitHub call after a timeout in one stop.

## Test plan

Real stop hook, a bare local origin, a fake `gh` that records its calls and can sleep past its bound.
Lasting:
1. Local path: origin has the branch at the PR head, APPROVED at that sha: the approved fact is written and the fake gh
   was never called (call log empty).
2. Fetch fails (origin path removed) with an old ref still present: the old ref is not used; gh is called with the
   30 s bound and its answer decides.
3. Stale ref: origin's branch moved after the local ref was written; the reviewer's APPROVED names the old sha:
   refused (not the head), no approved fact.
4. Another branch and a fork PR: origin's branch of that name differs from the reviewer's sha: refused as today.
5. Both fail: one retry after the wait (local read twice, gh once); no approval; the finding text names fetch and gh causes.
6. Deadline: with a spent budget the settle reads are cut at once and the stop still returns within the limit.
7. A CHANGES with no must-fix at the local path still refuses (value 6).

Transitional (owner rule #869): the existing R1 case that expects the 8 s bound to drop an APPROVED is kept only until
test 5 covers the same drop, then removed.

## Status

Spec written 09-12 (owner Q&A). Tests first: not started.
