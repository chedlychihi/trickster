<!-- template: spec -->
# Feature spec: the board sweep (story #283; owner Q&A 28-11, 4 rounds incl. the spec review's)
Replaced in part by `docs/specs/story-three-things.md` (#1192): no main stories, parts, triage or sweep.

Feature: one pass over the whole story list that proposes, in one question round, every triage exit, every home for
  buried work, the quick wins and the path. It wraps the planner (`docs/specs/planner.md`, #87) and takes over the
  separate triage and stale-items questions, so each decision is asked in one place. Absorbs #231 (re-home sweep) and
  #224's triage count; #224's other half ("the Away plan offers main stories") stays on #224.
Goal: the board stays clean and ordered without the owner hunting through it: nothing is buried in a finished story,
  nothing waits unseen in the Inbox, and the work that makes the next stories easier is offered first.
Who: the owner and every collaborator running orchestrate on their own clone; the dashboard's reader.
Compared with: Linear triage (the same four exits, suggestions accepted or declined, oldest first with an age), Jira
  backlog refinement (an accepted item is made "ready": here its "Done when" lines), GitHub Projects (status follows
  the merge: here Auto). No auto-close, no auto-archive.

## Flow

1. When (owner): a full sweep at session start (inside `skills/orchestrate/SKILL.md` step 2's attended block and step
   3's start question, replacing their separate triage, stale-items and plan questions) and when the user says
   "sweep" or "replan" (skill `checkup` may offer it). When an agent slot frees, the next job is the batch's next id
   with an agreed spec; no question unless none is ready. Never after a merge on its own.
2. Before computing (as today, outside `sweep.js`): `trickster story orchestrate --fix` (merged-not-moved stories move,
   `scripts/story/orchestrate.js:39-40`) and issue intake (`story idea` per unlinked open issue). `sweep.js` makes no
   `gh` call and never creates items.
3. Compute: `trickster story sweep` prints the 4 sections; `--json` gives the same plus counts. It never writes. The
   orchestrator adds only judgment: a one-line reason per proposal, proposed "Done when" lines, and a home where the
   code proposes none.
4. Auto (owner: only non-decisions, no question; ruling 28-11): steps with an agent-name prefix (`migrate-steps.js`'s
   `AGENT_REPORT`, #276's rule) are listed under Auto; every `sweep apply`, and `sweep apply --auto` alone, writes each
   one's text to its story's log as a report and resolves the step `moved` (kept, never deleted); skipped in Away.
5. Ask (owner): one round, one question per section (Triage, Re-home, Quick wins, Path), at most 4 in one call. Each
   question shows the section's top `sweep.perSection` proposals (default 4) as options; a ticked option is accepted.
   Each unticked item gets one short follow-up (its other exits) in a second round only if needed. Items past the top
   4 come next sweep.
6. Apply: `trickster story sweep apply <file.json>` (shape in Spec values). Items are checked in file order against a
   running list (accepts go to To do, uncapped: #313 part 5); an item whose story
   changed since the sweep (its `updatedAt`, the dashboard's `changed` rule, `scripts/dashboard/actions.js:9`) or that
   a rule refuses is dropped and named; the others are written in one locked write, one log entry each.
7. Undo (owner: honest wording): a story exit is undone with `story undo` (back to To do); step resolutions, log moves
   and the batch are not undone; a new sweep re-proposes them.
8. Away (owner): a freed slot takes the batch's next id with an agreed spec (accepted quick wins are at the batch's
   front), without asking; triage and re-home proposals become `later` log entries for the next attended block.

## The four sections (`scripts/story/sweep.js`, pure)

- Triage: every Inbox item not snoozed, plus snoozed ones that woke by `management-facts.js`'s `wake` rule (#224).
  Order (owner): oldest `touchedAt` first, then id; each shows its age in days. Each proposes an exit: `accept` (under
  a main story, or `--story <id>` as a step on the open story it names), `duplicate <id>`, `decline`, `snooze`. An
  accept also proposes 1-2 "Done when" lines (owner), a size (S, M, L; unsized: M) and the `leverage` tag where it fits
  (ruling 28-11), saved on accept; an accept as a step saves its "Done when" lines on the target story. An Inbox item naming `#id` appears here only.
- Re-home (owner: all kinds, detection by the code's existing patterns): (a) open steps on a Done story; (b) open steps
  matching `migrate-steps.js`'s `IDEA` patterns (`later:`, `Queued`, `Parked`…) on any story; (c) report lines are
  Auto, not asked. Lows on an open story that match neither stay where they are (CLAUDE.md: lows are steps on their
  owning story). Order: oldest first, age shown. Each proposes a home: the open story its text names (`#id`), else
  the open story under the same main story, else a new Inbox item; moving is `resolve <id>.<n> moved --to <target>`,
  with `story idea` first in the same apply item when the target is new.
- Quick wins (owner: stories that make the next stories easier): at most `sweep.quickWins` (default 3), from Next,
  the Inbox and the Re-home items, size S or M only (unsized counts as M, as `estimates.js`). Rank: open stories it unblocks (`after` waiters), then the
  `leverage` tag, then the smallest estimate. An Inbox item or a buried step proposed as a quick win carries its
  triage or re-home exit in the same option. Accepted quick wins go first in the batch's ids.
- Path: `planner.js`'s path (at most 6), Parallel now, Parked and Postponed, as `docs/specs/planner.md`; its own
  OK/change question is retired into this section. `story plan --path` stays for scripts.

## Retired (owner)

The separate triage question and the stale-items question ("keep, snooze, merge or drop") wherever they are asked:
`skills/orchestrate/SKILL.md` step 2 (c) and step 3, `skills/orchestrate/list.md`, `skills/orchestrate/notice.md`,
`skills/triage/SKILL.md`, `skills/session-end/SKILL.md`; the planner's OK/change question (`planner.md` Flow 5,
`skills/orchestrate/plan.md`). Each now says: run the sweep.

## Shows in

- Chat: the 4 sections, Auto, then the one round.
- Dashboard: Needs you gets one row without an id pill, `Sweep: n triage, n re-home, n quick wins`, linking to
  `/sweep`, a read-only page drawn through `parts.drawBody` from the sweep's JSON (escaped); hidden when all are 0.
  Needs you's triage count (`scripts/story/needs-you.js:30`) becomes the sweep's Triage count (#224's bug: it
  counted snoozed items).

## Spec values

- `story sweep [--json]`; `story sweep apply <file.json>`; refused for agents (`TRICKSTER_AGENT` set) and, in Away,
  written as `later` proposals only (the paths `inbox.js:26` and `resolve.js:18` take).
- Apply file: `{ "sweepAt": "<iso>", "goal": "<text>", "items": [ { "kind": "triage" | "rehome" | "batch",
  "id": <n>, "step": <n>?, "exit": "accept|duplicate|decline|snooze|moved", "target": <n>?, "main": <n>?,
  "doneWhen": ["…"]?, "reason": "…"?, "until": "<date>"?, "ids": [<n>…]?, "updatedAt": "<iso>" } ] }`.
- Config: `sweep.quickWins` and `sweep.perSection`, optional integers ≥ 1 (defaults 3 and 4), added to the SCHEMA
  (`scripts/lib/config.js:89`) and DEFAULTS (`:216`); no migration step (`migrations.js:8`: optional keys with
  defaults need none). `stories.staleDays` stays (the dashboard uses it).
- Apply items (test-writer 28-11): a `rehome` item without `target` makes a new Inbox item first; the batch item is
  `{ "kind": "batch", "ids": [...] }` with the goal from the file's top-level `goal`. `--json`: each proposal is an apply
  item plus `ageDays`; sections are cut to `perSection`, `counts` are full totals; `path` is the planner's output; the
  text output contains `story plan --path`'s text unchanged.

## Touches and reuse

New: `scripts/story/sweep.js`, `scripts/story/sweep-apply.js`, the `/sweep` page. Changed: `scripts/story/cli.js`,
`scripts/lib/config.js`, `scripts/story/needs-you.js`, the skills above, `docs/specs/planner.md` (Flow 5, Status).
Reuse: `planner.js` (path), `migrate-steps.js` (`REPORT`, `IDEA`), `management-facts.js` (`wake`), `inbox.js` and
`resolve.js` (exits, caps, agent and Away paths), `actions.js` (`changed`), `dashboard/inbox.js` (order).

## Not included

Auto-joining duplicates; a sweep after every merge; actions on the `/sweep` page; undo beyond `story undo`; any
project word in the rules (homes come from ids, main stories and the code's patterns only).

## Test plan

Tests in `test/story-sweep.test.js` (pure) and `test/journeys/sweep.test.js` (CLI), each failing today:
1. Triage: each Inbox item once, oldest first with its age; a snoozed item counts only once `wake` says so; an item
   naming `#id` is in Triage only, proposed as `accept --story` or `duplicate`.
2. Re-home: a step on a Done story and an `IDEA`-pattern step get a home; a plain low on an open story is not listed;
   a `REPORT`-pattern step is under Auto.
3. Quick wins: ranked by unblocks, then `leverage`, then estimate; never size L; at most `sweep.quickWins`.
4. Path equals `story plan --path`'s for the same store.
5. `story sweep` leaves the store's bytes unchanged; `--json` has 4 sections, Auto and counts.
6. Apply: accept (with "Done when"), rehome to a new idea, decline and batch in one file write together, one log
   entry each; two accepts into one main respect the cap in order; a stale `updatedAt` drops only that item, named.
7. Apply as an agent is refused; in Away it writes `later` proposals only.
8. A section over `sweep.perSection` offers only the top n; config refuses 0 and non-integers.
9. Dashboard: the Sweep row and its counts, hidden at 0; `/sweep` escaped; Needs you's triage count skips snoozed.
10. Skills: the 5 skill files and `plan.md` name the sweep and no longer ask triage, stale items or the plan
    separately; `test/planner-skills.test.js`'s "OK / change" assertion is rewritten to the sweep's round.

## Status

Spec agreed 28-11 (owner Q&A, 3 rounds, then the spec review's 4 questions). Tests first: commit "Tests first: #283
board sweep (failing)" (20 failing: `test/story-sweep.test.js` 10, `test/journeys/sweep.test.js` 7, 3 rewritten skill
assertions in `test/planner-skills.test.js` and `test/story-management-skills.test.js`). Built 28-11:
`scripts/story/sweep.js`, `sweep-apply.js`, `scripts/dashboard/sweep.js` (Sweep row, `/sweep`), the config keys, Needs
you's triage count and the skills. Fix round 1 (rulings 28-11): apply moves the Auto steps, unsized counts as M, the
accept proposes a size and tag, Needs you reads the facts, `/sweep` shows Parallel now, Parked and Postponed.
