<!-- template: spec -->
# Spec draft: parallel builds without late conflicts (story #742)

Route: normal (rules, small product code). Options for the owner.
## Status
Draft 06-12-2026. Spec only: no code, no tests. Unread claims: "not verified".
## Problem
Owner, 06-12: build and start PRs in parallel without conflicts or slow checks after approval. Catch it in the builder,
while it still has context, so the last PR is up to date and only one or two are left. Five failure kinds (06-12 letters):
1. Overlap: two stories in flight edit one file. (b) #252 and #733 both added tests to `test/dev-pin-merge.test.js`;
   found at merge time, then an agent, a new review, a new gate.
2. Shared generated files: every PR touches them. (c) the Version commit; (d) the lane line in
   `trickster.config.json`; the changelog.
3. Staleness: clean but behind after another merge. (a) #257 approved, #256 merged, a base merge, CI 7 min, a delta
   review. (e) six merges in sequence, each re-synced the rest.
4. Load: (f) agents ran heavy tests beside a local merge gate; it timed out three times.
5. Grouping: (g) related small stories built as separate PRs on the same files.

## Value
A late conflict costs a resolver, a review, a gate: 7 to 30 minutes. Found by the builder it is cheap.

## What exists today
- Overlap (1): the planner reads each story's spec `Touches:` and card Files and prints `Clashes` before an agent
  starts (`planner.js:118-143`, printed `:151-163`; `planner.sharedFiles`, `config-planner.js:5`). It only prints:
  nothing refuses a second builder; "never two agents on the same files" (`notice.md:8`) is a hand rule. A spec
  without `Touches:` is invisible to it (how many: not verified).
- Shared files (2): the Version commit is made at merge, local, never in the PR (`dev-release.js:42-63`). Changelog
  fragments are done (`changelog-fragments.md`, #668). Lane lines go with lane folders (#667, open).
- Staleness (3): `ship` merges the base into the branch once, at ship time (`base.js:5-19`, `ship.js:85`). Then nothing
  watches. `merge` refuses a PR behind the base: "merge it in, CI runs again" (`ci-merge.js:56-69`). Approval binds to
  the head sha (`review-settle.js:57`), so a base merge voids it.
- Train: `train.js` builds a group onto the base, one gate, one Version commit; red splits in halves. Refused on the
  GitHub route (`train.js:213`); #702 lifts that (spec read; code not verified).
- Load (4): `acquireHeavy` caps check, codex run and collect (`check.js:218`, `heavySlots`). Agents that run
  `node --test` by hand are not counted (not verified).
- Grouping (5): the playbook says same-file stories become one, in ordered parts (`team-playbook.md:33`). A rule only.

## Contract: options, each with a verdict
A. Declared touches gate the start. Each spec lists `Touches:`; the brief step refuses a builder whose files overlap
   a story in flight, or offers "same branch, as a round". Kinds 1, 5. Prevention. KEEP, in its smallest form: reuse
   `clashesOf` as a start check, not only a print. Product: `planner.js` and `cli-cards.js`, about 40 lines. Limit: it
   sees declared files only; a missed file still conflicts (B catches it).
B. Base watcher. After each merge, merge the new base into every in-flight branch worktree at once. Clean: only the
   new head is reported. Conflict: report file names to the orchestrator, who tells the builder while its context is
   warm. Kinds 1, 3. Early detection. KEEP. Product: one story subcommand run by the orchestrator after each merge,
   reusing `syncBase`, about 60 lines. Local worktrees only; it never pushes. A conflicted merge is aborted.
C. Merge order, most-clashing PR first. REJECT as code: `pick` orders by batch, then age (`train.js:25`); A and B
   leave few clashes. A playbook sentence is enough.
D. Generated files out of PRs: done or #667. Nothing new.
E. Merge train (#702). Approved PRs land as one tested group; nobody goes behind. Kind 3. KEEP, already specced. New
   rule, docs only: with 2 or more ready PRs use the train, never a series of single merges (`team-playbook.md:52`).
F. Approval survives a clean base merge (review bound to the PR's own diff). Saves a delta review only; the gate
   still runs. SAFETY COST: a clean textual merge can change behaviour (a renamed function), so the review judges a
   diff that no longer lands. REJECT. Kept form: the delta review reads only the base merge's own diff.
G. Cap on heavy jobs while a local gate runs. Kind 4. KEEP. Rule: while a merge or check gate runs, no builder or
   test-writer runs tests, and the orchestrator holds new check-running jobs (`notice.md:8`). Product option later:
   a slot wrapper for agents, about 30 lines (feasibility not verified).

## Prevention, detection, repair
- Prevention: A, the group rule, G, #667, #668. Early detection (while building): B, the plan `Clashes` line, the
  card-save overlap warning (both exist).
- Cheap repair (after approval): E for a group. One PR behind: B already merged the base; CI runs, delta review only.
- The owner sees: the `Clashes` line; one line per merge ("base moved: 3 branches updated, 1 conflict (#252: file)");
  the train line. Action only when a conflict names a file.

## Order by time saved per effort
1. G (docs, ~0): stops (f). 2. Group rule (docs), then A (~40 lines): stops (b), (g).
3. E (docs; code is #702): stops (a), (e). 4. B (~60 lines): moves (a), (b) to build time. C: one playbook line.
Covered, do not build twice: #667 (lane lines, d), #668 (changelog), #733 (one gate on the Version commit, c), #702
(train on GitHub). #737: not verified what it covers; read its spec first.

## Reuse and Touches
Reuse: `clashesOf` (`planner.js:118`), `syncBase` (`base.js:5`), `acquireHeavy`, the train. Touches: the playbook,
`skills/orchestrate/notice.md` (G, group, train), `scripts/story/planner.js`, `cli-cards.js` (A), a new file for B.

## Test plan
A: two cards share a file: the second brief is refused or offered as a round; a shared file (`CHANGELOG.md`) is not.
B: two branches, base moves, one clean and one conflicting: the file is named, nothing pushed, worktree clean.

## Out of scope
F, a daemon watcher, any change to a gate. Safety is unchanged: nothing reaches the base without the required check
green on exactly that content. No option here trades that, except 3(b) below, which trades review depth only.

## Owner questions
1. Build A as a refusal or a warning? (a) Refuse, and offer "same branch as a round". (b) Warn only. (c) Refuse only
   for code and test files, warn for docs.
2. Run B after each merge by the orchestrator or by hand? (a) Orchestrator, automatic. (b) By hand, when you ask.
3. Approval after a clean base merge? (a) Keep as is: new head, new CI, short delta review. (b) Skip the review for a
   clean merge: faster, less safe (the gate still runs).
4. Small related stories? (a) One PR in ordered parts by default. (b) Separate PRs, the train merges them.
