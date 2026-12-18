<!-- template: spec v3 -->
# Verdict head read locally first (#858)

Goal: a reviewer's APPROVED is no longer dropped because the PR head read is slower than the hook's bound. The
agent-stop hook (`liveHead` in `scripts/hooks/agent-gates.js`) reads the PR head at Waiting merge (#410) from GitHub
under `readMs()` (8 s, env `TRICKSTER_REVIEW_READ_MS`, `scripts/hooks/review-reads.js`). Under load that call takes
about 22 s on this PC, so the read fails, the APPROVED returns no fact (#854 made the drop visible as a finding) and
the reviewer is run again. The PR head is also in git: a quick fetch of the PR's head ref plus a rev-parse answers in
about a second.

## Spec values

Owner answers 09-12; spec review changes applied 10-12.

1. Local first: `liveHead` fetches the PR's private head ref, as `scripts/ship/ci-merge.js:26` and `merge.js:69` do (the
   PR number is known from the story's `pr` fact), never the branch ref and never a `refs/remotes/origin/*` name:
   `git fetch --quiet --no-tags origin +refs/pull/<n>/head:refs/trickster-verdict/<pid>-<n>`, then
   `git rev-parse --verify --quiet <that ref>^{commit}` (output trimmed of CR/LF), then `git update-ref -d` of it in a
   `finally`. Exit 0 and a 40-hex answer: that is the PR head, with no GitHub call. A fork PR, a renamed branch and
   another PR's branch need no special case: the number names the PR. Nothing writes `origin/<base>` or `origin/HEAD`.
2. Fetch settings (this supersedes "No fetch runs in a hook", `docs/specs/reviews-beside-check.md` value 6): the child
   runs with `GIT_TERMINAL_PROMPT=0`, `GCM_INTERACTIVE=Never`, `-c http.lowSpeedLimit=1 -c http.lowSpeedTime=6` (as
   `approval-carry.js:18`), `-c gc.auto=0 -c maintenance.auto=false` (no detached gc left on Windows), an argument
   array, `windowsHide`, and the bound `readMs()` (8 s). A cut fetch is killed; no git child stays.
3. Fallback and order: local fetch; when it failed, was cut, or answered non-40-hex, the GitHub read as today with a bound
   of 30 s (`ghReadMs()`, default 30000, its own unit; `TRICKSTER_REVIEW_READ_MS` keeps setting the 8 s git bound and
   stays the tests' seam); when both failed, a 2 s wait and the local read once more (order: local, gh, wait, local).
   An old ref is never used after a failed fetch (the ref is deleted each time). Still failing: no approval recorded as
   today, #854's finding stays and its text names the cause: `GitHub could not be read for PR #<n> (fetch: <why>; gh:
   <why>, tried twice): no approval recorded, report again when gh answers`. The stderr line carries the same causes.
4. Deadline: the stop hook's limit is 60 s (`hooks/hooks.json`). `agents-status.js` `stop()` sets one anchor at its start;
   `budget()` (`review-reads.js`) caps every read of the stop at 38 s from that anchor and gives what is left (1 ms when
   spent). No anchor set: today's 32 s window stays (in-process tests, other callers). Worst case: the live head read
   at most 38 s from the anchor (8 + 30 + 2 + 8 = 48 is cut by the cap), then the lock wait of `judge`'s `store.change`
   10 s (`artifacts.js` `withLock`), then `autoShip`: 48 s before autoShip, 12 s of margin. After a long failing read the
   settle reads get 1 ms and hold the approval (nothing approves); after a normal local read settle has about 36 s.
5. Threat model: a sloppy agent recording an approval for a head that is not the PR's live head. Bug classes: a stale
   local ref accepted; the ref of another branch; a fork PR; a fetch that fails open; the head moving between read and record.
6. Unchanged: the sha must equal the live PR head, in full (40 chars, #392); GitHub down and no local answer approves
   nothing; CHANGES and BLOCKED keep their fail-closed fact; CHANGES needs at least one must-fix finding; a non-reviewer's
   verdict is never a verdict; an APPROVED counts only after `settle` reads the PR open at that sha with its checks green.
7. State and branch limits: the local read cannot see the PR's state or its head branch, so `liveHead` returns
   `state: null`. In `verdictOf` (`agent-gates.js:127-128`) a null state skips both the closed-PR check and the
   `live.branch === head.branch` check; the judged head is the PR's (the sha must equal it). With `prGate.ci` "github", `settle` still reads the PR
   (`githubGreen`: open, head equals sha) before it writes an approved fact for a card or security approval; with "local"
   it reads only `checks.json`, and `merge.js` refuses a PR that is not open, so a closed PR is harmless there. A lensed or
   ux verdict (no settle) on a PR whose branch differs from the brief, or on a closed or merged PR, is recorded at the
   PR's head sha: harmless (the sha is the PR's head; the story is done or no approval is written). Head moved between
   read and record: one read per stop, recorded under the store lock, `settle` reads again and holds a moved head.

## Touches

`scripts/hooks/agent-gates.js` (`liveHead`; `verdictOf` lines 127-128: a null state skips the closed and branch checks;
the cause text and the retry), `scripts/hooks/review-reads.js` (`ghReadMs`, the 38 s anchored deadline in `budget`),
`scripts/hooks/agents-status.js` (`stop()` sets the anchor), `scripts/hooks/review-gate.js` (re-export),
`docs/specs/reviews-beside-check.md` (value 6: the sentence "No fetch runs in a hook" is superseded by this spec).
New files: `scripts/hooks/verdict-head.js` (`liveHead` moved out of `agent-gates.js`: local read, gh fallback, retry),
`scripts/hooks/head-fetch.js` (the fetch as its own child, whole-tree kill on timeout), test helpers
`test/helpers/timed-gh.js` and `test/helpers/hang-upload-pack.js`.
Read, not changed: `review-settle.js` (`githubGreen` keeps its own PR read, now cut by the deadline),
`scripts/story/facts.js`. Tests: `test/journeys/verdict-head-local.test.js` (new, lane entry in `trickster.config.json`);
`hook-timeouts-late.test.js` C5 and R1 and `review-release-github.test.js` set the env seam and keep passing; any that
pin 8 s for the GitHub read are changed and named in the report as a spec miss.
In-flight overlaps: no open PR touches these files (only #350, setup links). Merged #854
(`docs/specs/dropped-verdicts.md`) is the base; `fix/a-755-verdict-report-text` is merged.

## Alternatives and non-goals

- Raise only the GitHub bound to 30 s: every drop under load still costs 30 s of hook time; the fetch is the fast path.
- Fetch the branch ref (`refs/remotes/origin/<branch>`): fork, renamed and other-branch classes return, and a brief
  branch of `HEAD` or the base would overwrite a shared ref; the PR's private ref avoids all of it.
- Approve at the local branch head without a fetch: a stale ref accepted; never done.
- Retry the GitHub read twice: the hook limit is 60 s; not done.
- Reading the PR state or head branch locally: not possible from git; `settle` keeps the state check for approvals.

## Design probe

Uncovered: a PR closed or merged while its head is read locally: a lensed verdict is recorded, no approval follows.
General form: every verdict-head read tries the cheapest source that cannot be stale, then the authoritative one.
Wins: no dropped APPROVED and no re-run reviewer from a slow GitHub; an outage still approves nothing it should not.
Cost: one fetch per late reviewer stop (about a second); a few more lines in `liveHead`.
Changeability: the git bound is the env key, the gh bound `ghReadMs()`; the order is one function.

## Rollout

No config or state format change. The 30 s GitHub bound and the 38 s deadline are code defaults.
Reuse: the fetch of `ci-merge.js:26` and `merge.js:69`, the flags of `approval-carry.js:18`, `withLock`.

## Contract

`liveHead(ctx, number)` returns `{ head, branch, state }` or `{ failed: "<causes>" }`: on the local path `branch` and
`state` are `null`; from GitHub they are real. A caller treats `null` as unknown, never as a refusal. Every path ends in
a verdict fact at a sha equal to the read head, a fail-closed CHANGES fact, or the #854 finding naming the cause.
Never: an approval from a ref the fetch did not just update; a second GitHub call after a timeout in one stop.

## Test plan

Real stop hook, a bare local origin with PR refs, a fake `gh` that records its calls and can sleep past its bound.
Lasting:
1. Local path: origin holds `refs/pull/<n>/head` at the PR head, APPROVED at that sha: the approved fact is written and
   the fake gh was never called; the private ref is deleted afterwards.
2. Fetch fails (origin path removed) with an old private ref left over: it is not used; gh is called and decides.
3. Stale: the PR head moved on origin; the reviewer's APPROVED names the old sha: refused (not the head), no approved fact.
4. Fork PR, renamed branch, another PR's branch: the PR number picks the head; the reviewer's other sha is refused.
5. Order and both failing: fetch fails and gh fails: calls are local, gh, a 2 s wait, local; no approval; the finding
   names both causes (fetch and gh); no verdict fact written.
6. Head moves between read and record: the read head is the one recorded; `settle` reads again and holds a moved head.
7. Deadline: with an anchor and a spent budget the settle reads are cut at once and the stop returns inside 60 s; with
   no anchor the 32 s window is unchanged.
8. Null state: a lensed verdict on a PR whose branch differs from the brief, and one on a closed PR, are recorded at the
   PR head with no approved fact (value 7); a CHANGES with no must-fix still refuses (value 6).
9. Windows and Linux git: origin path with spaces and non-ASCII letters, an 8.3 temp path (`TEMP`/`TMP` short), CRLF in
   the rev-parse output trimmed, and no git child alive after a cut fetch (its pid is gone).
10. Fetch settings: the child gets the prompt-off env, the lowSpeed flags and `gc.auto=0` (read from a recording shim).
11. The 30 s gh bound: its own unit on `ghReadMs()` with an injected clock, no sleeping; the env key moves only the git bound.

Transitional (owner rule #869): the existing R1 case that expects the 8 s bound to drop an APPROVED is kept only until
test 5 covers the same drop, then removed.

## Status

Spec written 09-12 (owner Q&A); spec review applied 10-12. Tests first: the commit "Tests first: #858 verdict head read locally first (failing)" (test/journeys/verdict-head-local.test.js). Built 10-12: `scripts/hooks/verdict-head.js` (`liveHead`, moved out of agent-gates.js to keep it small), `head-fetch.js` (the fetch runner that kills the git tree), `ghReadMs`/`anchorAt`/`budget` in review-reads.js, the anchor in `stop()`. hook-timeouts-late B2 changed (it pinned the 8 s GitHub bound: a spec miss); R1 kept: it covers the CHANGES fact with GitHub down, which test 5 does not.

Later (security review lows, not built): head-fetch.js builds the taskkill path from `process.env.SystemRoot` (use a fixed path); a hung taskkill (5 s) outlasts the ms+4000 backstop; add `--no-write-fetch-head` to the fetch; two contended store-lock waits after a spent 38 s deadline reach about 58 s (the 12 s margin assumes one); test 9b (CRLF trim) has no Windows run.
