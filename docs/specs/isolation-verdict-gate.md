<!-- template: spec v3 -->
# Feature spec: the isolation verdict gates risky merges (#878)

Goal: an isolation-reviewer CHANGES, or none at all, can no longer let a risky PR merge.

## Problem

No gate reads the isolation-reviewer's verdict: `scripts/hooks/agent-gates.js` lets only the card-reviewer and the
security-reviewer approve, and `merge <pr>` (`securityAt`, `scripts/ship/merge.js`) reads only the security-reviewer's.

## Spec values

Owner decided.

1. On the risky route the merge gate requires an APPROVED from the isolation-reviewer at the PR head (full sha), next to the security-reviewer's.
2. The latest isolation verdict at the head being CHANGES, none, or an APPROVED on another sha blocks the merge, as the security-reviewer's does (`risky-approval.md`).
3. Normal and tiny routes are unchanged.
4. The rule lives in one place: one list of the risky route's merge-gate roles (`security-reviewer`, `isolation-reviewer`) that the gate walks, so a later profile knob can drive it.

## Touches

`scripts/ship/merge.js` (`securityAt`, `ready`), `scripts/ship/approval-carry.js` (only if the carried approval must know the second role); `test/unit/isolation-verdict-gate.test.js` (new). Not touched: `scripts/hooks/agent-gates.js` (another story).

## Alternatives and non-goals

Making the isolation verdict count for the `approved` fact (auto-ship): not asked; only the merge gate. A profile knob: later, value 4 keeps room.

## Design probe
Uncovered: a risky PR whose isolation review never ran merges today
General form: one role list per route that the merge gate walks
Wins: closes the hole; a later knob edits one list
Cost: one more required review on every risky PR
Changeability: the roles of a route are one list

## Rollout

- No config key, no state format change, no `MIGRATIONS` or `REPAIRS` step. A project gets the rule with the next plugin update. Undo: revert the commit.
- Risky route (a merge safety gate): test-writer, then security-reviewer.

## Contract

- New: refusal `risky route needs the isolation-reviewer's APPROVED at <sha7>`.
- Kept: the security-reviewer's refusal and every other merge refusal.

## Test plan

New file `test/unit/isolation-verdict-gate.test.js` (fixture `train` + `reviewing` + `routeOf`, real hook, fake gh):
- risky, security APPROVED, no isolation verdict at the head: `merge 1` refuses with the new line; the isolation APPROVED then merges.
- risky, latest isolation verdict at the head is CHANGES: refused, PR stays open.
- risky, isolation APPROVED on an older sha: refused (a stale sha counts for nothing).
- normal route: merges with no isolation verdict (guard, passes before and after).

Reuse (skill `reuse-first`): extend `securityAt`'s `verdictAt` read over a role list; the hook already records the isolation verdict fact (`CORE`, `agent-gates.js`). Tests reuse `test/helpers/merge-train.js`, `review-hook.js` and the shape of `test/journeys/risky-approval.test.js`; no new helper.

Threat model (sloppy agent): a CHANGES from a reviewer the gate ignores lets a risky PR merge unread; only hook-written verdict facts at the full head sha count, so a typed log line or an older sha cannot approve.

## Status

Tests first: a2829d40ea100f816987911c1b2ff167fb886e03
Built: the risky route's merge roles are one list (`RISKY_ROLES`, `scripts/ship/approval-carry.js`) that `securityAt` and the carry walk.
