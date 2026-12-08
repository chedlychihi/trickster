<!-- template: spec -->
# Feature spec: reviews run beside the check, one rule on both routes (story #715, holds #719)

Feature: reviews beside the check
Goal: a reviewer no longer waits for the check; `approved` is written only once the check at its sha is green.
Problem: the start gate of #420 Part 1 refuses a card-reviewer or security-reviewer until the head has a green
  `trickster check --light`: about 30 idle minutes per PR, and a review finding costs a second full check. On the
  GitHub route (`prGate.ci: "github"`) ship runs no lane, so no local green ever exists: the reviewers were refused
  on PR #249, the first PR after the switch, until a full local check ran.
Who: the orchestrator and its reviewers, on every built story; the owner sees shorter stories.
Flow:
  1. The build ends → the check starts (local: `trickster check --light`; GitHub: ship pushes, the run starts) and
     the reviewers start at once on the built sha.
  2. A reviewer ends APPROVED before the green → its verdict fact is written, the log says the approval is held.
  3. The check goes green at that sha → the `approved` fact is written (value 5); a red check writes none.
  4. A red check or a CHANGES → one fix round with both lists; the new head gets one check and one review.
Who can do what: reviewers give verdicts as today; only the hook, the check and the merge write `approved`.
Created / changed: no new file or fact kind; `approved` facts always carry `sha`.
Ends / cleanup: a held approval is only a verdict fact: nothing to sweep; a new head makes it stale.
Settings: none. The route is the base's `prGate.ci`, the required run the base's `prGate.requiredChecks`.
Notifications: one story log line per held approval and one per release; no finding, no problem entry.
Reuse: `greensOf`, `triggered`, `headOf`, `atStart` (`scripts/hooks/review-gate.js`); `judge`
  (`scripts/hooks/agent-gates.js`); `verdictAt` (`scripts/story/facts.js`); `readChecks`, `refusal`
  (`scripts/ship/pr-checks.js`); `finalChecks`, `requiredFor` (`scripts/ship/ci-merge.js`); `kindOf`
  (`scripts/lib/config-ci.js`); `context`, `baseGate` (`scripts/ship/context.js`); `branchCommits`, `isCodeFile`
  (`scripts/checks/feature-tests.js`, as `recordBuilt` uses them); `autoShip`. New: `greenAt` and `settle` (none
  exists: searched `holdsApproval`, `approved`, `verdictAt`, `released`).
Not included: a poller or a new command that releases approvals; a review requirement on `merge <pr>` for the
  normal route (today it asks none); a new round count; the GitHub merge train; a sha-strict train reader.
Open questions: none open.

## Spec values

1. Start: a card-reviewer or security-reviewer starts on a built story with no green asked. `atStart` reads no
   check state at all. Its other refusals stay: a brief naming the base, a protected branch or HEAD, however
   spelled; a brief branch other than the built fact's. The full head still lands on the `agent-started` fact.
2. Counting rule, both routes: an APPROVED counts only when the check for its full 40-character sha is green.
   `greenAt(root, store, id, sha, { timeout = 8000 })` answers `green`, `none` (with a reason) or `unread` (with
   the error); only `green` counts. It builds its own context with `context(root)` of `scripts/ship/context.js`
   (the repository from the origin remote); it never needs the hook's or the lane's ctx.
3. Route: the `prGate.ci` of the already fetched `refs/remotes/origin/<base>:trickster.config.json`, read with no
   fetch (`baseGate` gains `{ fetch: false }`; a stale base is fine for a route flag). A base that cannot be read
   (offline clone never fetched, the install PR) means the local route. The branch's own config never decides.
4. Local route: `green` is that sha as a key of `checks.json`'s greens, through today's `greensOf` (a full
   certificate; partial lane evidence, a prefix sha, a dirty or one-lane check are no green, as today).
5. GitHub route: `green` is the merge's own last decision at that sha. The story's PR (its non-forced `pr` fact) is
   OPEN with head equal to the sha before and after the read, and `refusal(readChecks(...), requiredFor(gate,
   result, false), { anyRed: true, github: repo, repo, list })` is null, `gate` the base config of value 3.
   `finalChecks` and `greenAt` call one shared function that prints nothing; no second reader. No PR, a merged or
   closed PR, another head, a pending, missing or red run: `none`. gh fails or is cut at the bound: `unread`.
6. Bounds: every gh call and every git read on this path gets an explicit `timeout` (8000 ms; `readChecks` gains
   an optional `timeout`, default unchanged for the merge). No fetch runs in a hook. The hook passes the bound from
   `TRICKSTER_REVIEW_READ_MS` when set (the tests' seam). Stop hook budget against its 60 s: `liveHead` 8 s, the
   route read 8 s, `pr view`, `pr checks`, `pr view` 24 s, the lock wait 10 s: 50 s at worst.
7. `settle({ root, store, now }, id, sha, by, opts)` is the only writer of a non-forced `approved` fact. Order:
   `greenAt` first, outside any lock (it is bound to the sha, so it stays valid); `opts.green: true` (the merge)
   skips it. Then, under the story store's lock, facts are re-read and one fact with `sha` is written when all
   hold: the story is not Done; no round-cap question is open; normal or tiny route: the card-reviewer's latest
   no-lens verdict at the sha is APPROVED (`verdictAt`); risky route: the card-reviewer's and the security-
   reviewer's both are; the story is not built (value 8), or the green was `green`; no non-forced `approved` fact
   with that sha exists (a forced one at the sha does not stop the write).
8. Built, for `settle`: today's `triggered` (a built fact, or a builder's or Codex's stop), or `recordBuilt`'s own
   test in any mode: the verdict's branch has a non-merge commit with a code file (`branchCommits`, `isCodeFile`).
   Never "the branch is ahead of the base": a Tests first commit or a docs-only branch is not built, as today.
9. `settle` runs at three moments that already hold the evidence, never on a timer:
   a. a reviewer's stop (`judge`, after the verdict fact), `by: "hook"`, then `autoShip` as today;
   b. the end of a green, certified `trickster check` (where `checks.json` is saved; ship's own light check goes
      through the same code), for the linked story at the checked sha, `by: "check"`, then `autoShip`;
   c. the merge, `by: "merge"`, `opts.green: true`, no `autoShip`: in `trickster merge <pr>` after its last gate
      passed and before the merge, at the PR head (for the record: nothing reads it there); and in `ready` when
      the train asks `approved` and no fact exists, just before the refusal at `merge.js:90` (`ready` has proved
      the head's status and checks by then). A failed write is one stderr line, never a refusal of its own.
10. Held, not lost: an APPROVED that does not settle keeps its verdict fact and its report entry. `judge` adds no
    finding for it; the story log gets `<role>: APPROVED at <sha9> held: <reason>; it counts when the check is
    green at that sha`. A release at 9b or 9c logs `approved at <sha9>: released by the check|the merge`.
11. One fix round: a red check and a CHANGES on one head are one round. The orchestrator waits until the check and
    every started reviewer ended, then sends the same builder one brief with the failing lines and the findings;
    the new head gets one check and one review. The round count stays the CHANGES verdicts of today.
12. GitHub route order: build, ship (it syncs the base and opens the PR), then the reviewers beside the run. A
    reviewer started before the ship is allowed; a head moved by the sync makes its verdict stale (value 2).
13. Unchanged: the merge needs its check green and, on the risky route, the security-reviewer's APPROVED, both at
    the PR head; a later CHANGES at the head cancels an earlier APPROVED there; forced `approved` facts never count
    for the train; a story not built is judged as today; ux, isolation and project reviewers are not gated.

## Touches

**Files and callers**:
- `scripts/hooks/review-gate.js`: `atStart` loses the green read and `failed`; `holdsApproval` becomes `greenAt`;
  new `settle`. Callers: `scripts/hooks/agents-status.js` (`start`), `scripts/hooks/agent-gates.js` (`judge`).
- `scripts/hooks/agent-gates.js`: `judge` drops `held` as a finding and its inline `approved`, calls `settle`.
- `scripts/hooks/agents-status.js`: the `gate?.failed` line goes; comment.
- `scripts/ship/ci-merge.js`: `finalChecks` split into the silent decision and its report. Caller: `merge.js`.
- `scripts/ship/pr-checks.js`: `readChecks` takes an optional `timeout`. Callers: `merge.js`, `ci-merge.js`.
- `scripts/ship/context.js`: `baseGate(root, base, { fetch })`. Callers: `merge.js`, `train.js`, `ship.js`.
- `scripts/lanes/check.js`: `settle` after `Status.save`, beside `recordBuilt`. Callers: the CLI, `ship.js`.
- `scripts/ship/merge.js`: `settle` before `mergePr` and in `ready` (value 9c). Caller of `ready`: `train.js`.
- `scripts/story/facts.js` (`WRITERS.approved` text), `scripts/story/check-invariants.js` (`AGENT_FACTS`: an
  `approved` by the check or the merge has no agent): the builder reads both before the first line.
- Text: `skills/orchestrate/notice.md` (lines 16, 38: values 11, 12), `agents/builder.md`,
  `agents/card-reviewer.md`, `agents/security-reviewer.md`, `agents/qa-runner.md`, `rules/workflow.md`, a
  `docs/changes/` fragment. Pointers to this spec where the old start refusal or `holdsApproval` is stated:
  `docs/specs/faster-stories.md` (done), `docs/specs/workflow-simplify-part2.md` (lines 37-39),
  `docs/specs/workflow-trust.md` (lines 83, 149), `docs/specs/one-ci-loop.md` (line 33).
**Old tests**: see `## Old tests to update`.
**Lanes**: `story`, `ship`, `docs`. A new test file joins its lane's `files` and `command` in the same commit.
**Build items**: 7 (start; route and local green; GitHub green and bounds; `settle`; value 8; the calls; texts).
**In flight**: PR #249 (#675) edits `skills/orchestrate/notice.md`, `agents/builder.md` and
  `agents/card-reviewer.md`; it lands first, this branch merges the base before its text edits.

## Alternatives and non-goals

- Release only in `trickster merge` (reads verdict and green): smallest, but the local train and `autoShip` need
  the fact before any merge runs. Kept as moment 9c: on the GitHub route it is for the record, not a gate
  (nothing blocks on `approved` there; the merge re-checks the green and the risky security verdict itself).
- Rejected: a watcher polling GitHub, or `trickster story check` running `settle` (a fourth moment, a poll in
  disguise, nothing needs it); a new `held` fact kind (the verdict fact already is the held approval); a train
  reader strict on the fact's sha (it breaks ship's base sync and the dev channel's version commit).
- Why the writer cannot approve a red sha: one writer, which needs `green` at the exact full sha at write time,
  and every unknown (`unread`, no PR, a moved head, a cut read) is "not green". The merge runs its own gate after.

## Rollout

- No config key, no state format change, no `MIGRATIONS` or `REPAIRS` step. Old `approved` facts without `sha` stay
  valid; `settle` may add one fact with the sha beside one of them.
- Pin window: hooks run from the pinned copy, so a project gets the new rule with `trickster update`; until then
  its reviewers keep today's start refusal. Undo: revert the commit; held verdict facts stay harmless.
- Risky route (a hook and a safety gate): test-writer, then security-reviewer and isolation-reviewer.

## Contract

- Removed: the start refusal `#<id> head <sha9> on <branch> has no green \`trickster check --light\`: run ...`;
  the stop finding `no green light check at <sha9>: run ...`; the start's `hook-failed` fact for `checks.json`.
- New: the two story log lines of value 10; `approved` facts by `check` and `merge`, `data.sha` on every one;
  `readChecks`'s `timeout`, `baseGate`'s `fetch` option; the env `TRICKSTER_REVIEW_READ_MS` (tests).
- Kept: the verdict line format, the brief-branch refusals, every `PR check ...` and `PR checks ...` line, the
  `finalChecks` errors, `prGate.ci`, `prGate.requiredChecks`, `checks.json`'s shape, the train's refusal text.

## Test plan

Journey start (`test/journeys/review-gate.test.js`, through the hook's stdin, as today):
  1. Built story, no `checks.json`, card-reviewer start → allowed; `agent-started` carries the full head.
  2. Same for security-reviewer, with and without `Lens:` → allowed.
  3. Refused: brief branch is the base, a protected branch or HEAD (each alias) → today's text, nothing started.
  4. Refused: brief branch other than the built fact's → today's text naming both.
  5. `checks.json` unreadable (bad JSON, a folder) → start allowed, no `hook-failed` fact, the file stays in place.
Journey local route (`test/journeys/review-release.test.js`):
  6. APPROVED at the head, green already saved → verdict fact and `approved` (`by` hook, `sha`), no held line.
  7. APPROVED, no green → verdict fact, held log line, no `approved`, no finding, no round counted.
  8. Then a real green `trickster check --light` at that head → one `approved` (`by` check, `sha`), release line.
  9. Then a red check at that head instead → no `approved`; a later green at a new head releases nothing.
  10. Sha mismatch: green at a prefix, at the parent, at another branch's head → held.
  11. Green, then a red at the same head, then APPROVED → held.
  12. `checks.json` unreadable at the stop → held with the error, no `approved`; the file stays in place.
  13. APPROVED held, then CHANGES at the same head by the same role, then the green → no `approved`.
  14. Risky: card APPROVED held, security APPROVED, green → one `approved`; security missing or CHANGES → none.
  15. Race: the check's end and a reviewer's stop settle at once → exactly one `approved` for the sha.
  16. An open round-cap question, or a Done story → the green releases nothing.
  17. Forged green rows in `runs.jsonl` with no `checks.json` entry → held.
  18. Not built (only `tests-written`; a docs-only branch) → APPROVED approves at the stop, no check asked.
  19. Light mode, a code commit on the branch, no built fact, APPROVED, no green → held; then the green → released.
  20. A forced `approved` at the sha, a valid APPROVED and the green → `settle` still writes its non-forced fact.
  21. The base's config unreadable (no `origin/<base>` ref) → the local route decides; no fetch is run.
Journey GitHub route (`test/journeys/review-release-github.test.js`, a fake `gh`, base config `ci: "github"`):
  22. APPROVED with the required run green at the PR head → `approved` at the stop; no `checks.json` is read.
  23. Run pending, missing, red or cancelled; another check red → held, the reason names the check.
  24. PR head differs from the verdict's sha; no PR yet; the head moves between the two reads → held.
  25. `gh pr checks` fails → verdict fact kept, held "PR checks not read", no `approved`.
  26. A `gh` that hangs, `TRICKSTER_REVIEW_READ_MS=300` → cut at the bound, held; a story command beside it works.
  27. A green local `checks.json` entry at the sha on this route → still held (the route's check decides).
  28. The branch's config says `ci: "local"` or drops the required name, the base's does not → the base decides.
  29. A green entry of the required name that is no `trickster-ci` pull_request run of the repository → held.
  30. The story's PR is merged or closed, a held APPROVED, a green run → `none`, no `approved`.
Journey merge (`test/ci-route-review.test.js`, `test/ship-merge-fixes.test.js`, `test/journeys/merge-train.test.js`):
  31. Held approval, `trickster merge <pr>` passes its gates → `approved` (`by` merge) before the merge.
  32. The merge's gate refuses (red or pending run, moved head) → no `approved`, the refusal unchanged.
  33. Train: a forced `approved` only and no APPROVED verdict → `not ready`; a released one → ready.
  34. Train, local route: held, then the check's green releases → the train takes the PR.
  35. Train: the PR status is green (another clone's check), no `checks.json` entry here, a held APPROVED →
      `ready` settles (`by` merge) and the train takes it; with a CHANGES at the head instead → `not ready`.
  36. `finalChecks` prints and refuses exactly as before the split; `readChecks` with no `timeout` as today.
Rules (unit tests): `greenAt` per route and answer; `settle`'s conditions one by one, idempotent on a second call.
Text (`test/faster-stories-rules.test.js`): notice.md names values 11 and 12 and no "before any reviewer" check.
Test files: `test/journeys/review-gate.test.js`, `test/journeys/review-release.test.js`,
`test/journeys/review-release-github.test.js`, `test/ci-route-review.test.js`, `test/ship-merge-fixes.test.js`,
`test/journeys/merge-train.test.js`, `test/faster-stories-rules.test.js`

## Old tests to update

- Change with the rule: `test/journeys/review-gate.test.js` (each start refused for a missing green, the two
  guard rows, the unreadable `checks.json` rows); `test/faster-stories-rules.test.js` (the refusal text row);
  `test/helpers/review-gate.js`.
- Must stay green, output unchanged: `test/ci-route-merge.test.js`, `test/required-ci-run-merge.test.js`.
- Save a green before approving and read the `approved` fact (it now carries `sha` on every route: check each
  exact-data assertion): `test/journeys/hook-timeouts-late.test.js`, `test/journeys/hook-timeouts-verdict.test.js`,
  and in `test/journeys/`: `risky-approval`, `guardrails-rounds`, `guardrails-counting`, `guardrails-threats`,
  `guardrails-answers`, `review-classes`, `approve` (each `.test.js`).

## Failure modes

- Unreadable `checks.json`, gh down or cut at its bound: `unread`, held, no `approved`; the next moment of value 9
  tries again. An unreadable base config: the local route, where only a real local green counts.
- gh down, the PR head unread after Waiting merge: #410 stays (no verdict fact; the reviewer reports again).
- `autoShip` at the check's end finds an agent still in the worktree: its skip line lands in the log; ship by hand.
- No story linked at the check's end, or a crash before `settle`: the verdict fact stands; a later moment settles.

## The head an approval counts at (#730)

Owner decided. An approval counts only at the exact PR head sha: in `merge <pr>` and both merge trains, on every
review route (the `approved` fact; on the strict route also the security-reviewer's verdict).

1. A head also counts when only these sit on top of the approved sha, one or more in a row: a version-only commit
   (`versionParent`), or a merge of the base: first parent the previous step, second parent a commit of origin/<base>,
   tree equal to git's own clean merge of the two. Anything else (a code commit, a merge with edits, a merge of
   another branch) ends it. A verdict given at the head itself wins over a carried one.
2. `merge <pr>` refuses a story that has a non-forced `approved` fact when none counts at the head. A story with no
   `approved` fact merges as before; verdicts held at the head still release it (value 9).
3. A forced `approved` fact keeps today's meaning: the trains never count it, `merge <pr>` is the owner's accept.
4. The refusal is one line naming the approved sha, the head, and the reviewer to run on the head.

Test plan: the "#730" tests of `test/review-release-merge.test.js` (`merge <pr>`, strict route, both trains).

## Known limits

- On the GitHub route a held approval is released only by the merge: until then the story shows no `approved`.
- A CHANGES after a written `approved`, or a later red at its sha, does not withdraw it. Covered only on the risky
  route (`securityAt` reads the latest security verdict).
- A PR that falls back to the local merge gate (it edits `.github/` or the config) is still judged here by its CI
  run; the merge runs the local gate after, as today.
- Value 11 is a text rule: no hook stops an orchestrator that sends two briefs. Sloppy, not hostile.

## Open questions

None open. Spec review 1: value 8 closes Light mode; `trickster story check` does not run `settle`.

## Design probe

- Not covered: a project whose required check is neither route's (a third CI); several PRs for one story.
- General form: approved(sha) = verdicts(sha) and green(sha), written at the moments either side changes.
- Quick win: value 1 alone removes the idle wait; values 5 to 9 make the GitHub route work without a local check.

## Status

Spec written 06-12 from the owner's decisions (#715, #719); spec review 1 (8 findings) folded in. Nothing built.
Tests first: the commit "Tests first: #715 reviews run beside the check (failing)" (rows 1 to 36; the unit tests of `greenAt` are
not written: its answer shape is not specified). Built: `scripts/hooks/review-settle.js` (`greenAt` answers `{ state: "green" | "none" | "unread", reason }`, `settle`),
`atStart` without the green, `decideChecks` split out of `finalChecks`, the three moments of value 9, the texts.
#730 tests first: the commit "Tests first: #730 an approval counts only at the PR head (failing)". Not built.
