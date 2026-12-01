<!-- template: spec -->
# Feature spec: story branches for experimental stories (story #408; owner decisions 01-12)

Feature: a story likely to change gets its own long-lived branch. Its parts merge into that branch with lighter gates;
  the base branch gets the whole story as one PR, once the owner accepted the built story.
Goal: an experimental story (a redesign, a large feature) stops landing half-done parts on the base branch, and its
  later parts stop stacking PRs on each other's open PRs.
Who: the orchestrator (opens, syncs and finishes story branches), builders and pr-shipper (ship parts into them), the
  owner (turns the branch on or off for a story, accepts the built story).
Builds after: the merge train (merge-train.md), parts (`story set --parts`, `mergedPrs`), the work router's routes
  (work-router.md), the merge gate's temp merge for a branch behind its base (ship-merge.md).

## Owner decisions (01-12, binding)

1. Automatic by rule: a size L feature, or a story whose parts redesign screen files (`ui.files`), gets a story
   branch. The owner turns it on or off per story (a story setting) until its first part merges.
2. Parts merge into the story branch with lighter gates: tests first, the card review and the affected tests. A risky
   part keeps threats-before-tests and its own security review.
3. After every merge into the base, the base is merged into each open story branch. A conflict goes to a pr-shipper
   that keeps both sides, checked by the card-reviewer; the owner hears only when that fails.
4. The story reaches the base after the owner's accept (Look on the built story) as ONE PR, reviewed as a whole
   (security too when any part was risky), through the full merge gate.
5. A dropped story's branch is kept 30 days (named on the story); then cleanup deletes it.
6. Normal stories are unchanged: their code parts merge into the base one at a time; spec and docs PRs stay allowed.
7. Q1: the git hooks know a story branch by its `story/` name prefix (pure, no state read, fails safe). A project
   that already uses `story/` branch names gets those guarded too.
8. Q2: Away may merge finished parts into a story branch; the base gets the story only after the owner's accept.
9. Q3: a story-branch story's spec is its story branch's first commit and reaches the base with the story (no
   separate spec PR into the base).
10. Q4: deleting a story-branch story stays a delete; its branch is named in the `story-branch-dropped` fact and in
    the cleanup list until removed (kept 30 days).

## Compared with

- GitHub merge queue: a queue per target branch; any branch, a story branch too, can be a PR's base. Kept: parts are
  ordinary PRs whose base is the story branch; nothing new on GitHub's side.
- GitLab merge trains: a train per target branch. Here the train stays for the base only (part merges are one at a
  time, decision 2's lighter gate); the story's final PR rides alone.
- Trunk-based development: short-lived branches and feature flags, long-lived branches discouraged for drift.
  trickster cannot add flags to another project's code, so the story branch is the flag; the drift is answered by
  decision 3 (merge the base in after every merge, never a rebase), and the branch exists only for opted-in stories.
- Graphite stacks: each PR on the one before, restacked (rebased) when the base moves, merged bottom-up. Rejected:
  rebasing pushed branches is against the project's rules, and a stack still lands each part on the base one by
  one, which is what an experimental story must not do.
- Why this design: one branch per story, merges only (no rebase, no force-push), every part still gated and
  reviewed, and the base sees the story only once, after the owner's accept.

## Behaviour

1. The setting. A story field `storyBranch`: `on`, `off` or absent (absent: the rule). The rule (pure,
   `storyBranchOf(story, cards, config)`): `on` when the story's kind is `feature` and its size is `L`, or when any
   saved card of the story names a file matching the screen-file patterns (`ui.files`, the same matcher as the
   Screen comparison: `scripts/lib/ui-targets.js`); without `ui`, only the size counts. The rule is read again at
   each card save and frozen at the first part's merge (into any branch).
2. Owner's switch: `trickster story set <id> --story-branch on|off|auto` (`auto` removes the field). Refused after
   the first part merged: `#<id>'s first part merged (PR #n); the story branch setting is fixed now`. Refused for an
   agent (`TRICKSTER_AGENT` set): it becomes a proposal, as `story delete` does today. `story show` prints one line
   `story branch: <name> (on by rule: size L | screen files | owner)` or `story branch: off (owner)`.
3. Opening. The story's spec ship (decision 9) or `trickster story card brief <id>`, whichever comes first for a
   story with the setting on: creates
   `story/<ref>-<slug>` on origin at `origin/<base>`'s sha through the GitHub refs API (`gh api …/git/refs`, no local
   push), stores `link.storyBranch` and records `story-branch {branch, sha}`. The brief names the story branch as the
   part's base (`git worktree add -b <part branch> <wt> origin/<story branch>`). Idempotent: an existing branch at a
   sha the base contains is reused; one with other commits and no `link.storyBranch` refuses, naming it.
   The spec ships from a spec branch cut from the story branch with `--base <story branch>`; its PR merges through
   the part gate (step 6) without tests-first (docs only) as the branch's first commit; it is not a part (does not
   freeze the setting). Turned off while only the spec is on it: the spec ships into the base as today.
4. Guard. The git safety hooks treat every branch named `story/…` as guarded (no commit, local merge or push by
   hand), by the name alone (decision 7). `ship` refuses a story branch as its own branch, except the finish (step 8).
5. A part ships. `trickster ship` on a part branch of a story with `link.storyBranch` targets it by default (`--base`
   still wins); the base sync merges the story branch into the part; the light check runs the part's lanes, as today.
6. A part merges: `trickster merge <pr>` with the PR's base a story branch takes the part gate: the open-head,
   `local checks` status, required checks and template checks of today; the part's tests-first (its own
   `Tests first:` commit before its first code commit, counted from its fork off the story branch, and its
   `tests-written` fact); the `approved` fact at the part's head (the card review); a risky part also the
   security-reviewer's APPROVED at the head (today's #392 check); then `localGate` with the lanes of the part's
   changed files. Not run on a part: the audit ratchet, the Look OK, the dev channel's Version commit and tag, the
   story-invariants gate, the graph rebuild. The `merged` fact carries `base: <story branch>` and `part: n`; the
   watcher's reconcile treats a merge into a story branch as a part (`notePartial`), never as the story's done.
   Away may merge a part (decision 8). A part never rides the train (the train lists PRs into the base only).
7. Sync. After each merge into the base (`merge <pr>` and each train group, after the tag; never failing the merge)
   and by hand with `trickster story branch <id> --sync`: for each open story branch behind `origin/<base>`, the
   GitHub merges API (`gh api …/merges`, base = story branch, head = base, message `Sync <base> into <branch>`)
   writes the merge commit on GitHub; no checkout, no local push. Recorded `synced {branch, base, sha}`.
   A conflict (HTTP 409): `sync-conflict {branch, base}` and a story step `resolve the sync conflict`; the
   orchestrator starts `trickster:pr-shipper` on a sync branch `chore/<ref>-sync-<n>` cut from the story branch,
   which merges `origin/<base>` in, keeps both sides, runs the affected tests and ships it with `--base <story
   branch>`; `trickster:card-reviewer` reviews the resolution diff (both sides kept, nothing dropped) and records its
   verdict; the sync PR merges through the part gate (step 6, tests-first not asked: it has no code of its own
   beyond the two sides). After the reviewer's second CHANGES, one needs-you line names the story, the branch and
   the files; until then the owner hears nothing. Story branches sync one at a time, in story order.
8. Finish. All parts merged (`parts` count reached and no part step open) → the story moves to `look` (Your look);
   the owner looks at the built story from a worktree of the story branch (the preview as today) and records
   `look-ok --by you`, the accept, whatever `ui.lookStep` says. Then the main conversation (or pr-shipper) runs
   `trickster ship --story <id>` from a clean worktree of the story branch: refused without the owner's look-ok,
   while the story branch is behind `origin/<base>` (sync first) or while a sync PR is open. It runs the light
   check against the base (every lane the whole story touches), skips the push when origin's story branch already
   is that head (never pushes a story branch), posts the status and opens the one PR `<ref>: <title>` into the base.
9. The final PR's gate: everything `trickster merge <pr>` asks today (status, required checks, template, Look OK,
   the story-invariants gate, `localGate` with every lane the story changes and the audit ratchet, the dev channel's
   Version commit and tag), plus an `approved` fact at the PR head from a card-reviewer that reviewed the whole diff
   (`origin/<base>...<story branch>`), plus, when any part's route was risky, the security-reviewer's APPROVED at
   the head (one whole-story security review). Tests-first on the final PR reads the parts: every first-parent
   commit of the story branch is the spec merge (docs only), a part merge whose `merged` fact has its part's
   `tests-written`, a sync merge (its second parent in the base) or test-only; anything else refuses naming it.
   The train takes the final PR alone (as a High-risk PR). Its merge is the story's `merged` into the base: done as today.
10. Drop. `trickster story delete <id>` (or a merge into another story) of a story with an open story branch keeps
    the branch: it records `story-branch-dropped {branch, sha, until: now + state.retentionDays}`, prints the branch
    and the date; the story itself is deleted as today (decision 10). Open part PRs into that branch are closed with a
    comment naming the drop. Turning the setting off before the first merge on a just-opened, empty branch deletes
    the branch at once (nothing to keep).
11. Cleanup. `trickster story orchestrate`'s sweep and the project-cleanup skill list each dropped story branch whose
    `until` passed; cleanup deletes it on origin (`git push origin --delete` refused by the guard, so through the
    refs API) after the owner's yes, as for other remote branches. A merged story's branch goes with the merged
    branches (it is merged into the base). Part branches merged into a story branch go once the story merged.

## Who can do what

The owner: the switch (2), the accept (8), the yes to delete a dropped branch (11). The orchestrator: opening (3),
sync (7), starting the conflict's pr-shipper, the finish; in Away, part merges too (never the final PR). Builders:
part branches only. pr-shipper: the spec ship, part ships, sync branches, the finish ship. Nobody commits or pushes
on a story branch by hand; agents never toggle the setting.

## Config keys

None. The rule's inputs are existing keys (`ui.files`, `branches.base`); the 30 days are `state.retentionDays`
(default 30). Story fields `storyBranch` and `link.storyBranch` are optional (absent: the rule, no branch), so no
config or state migration step; this repo's `trickster.config.json` is unchanged. New fact kinds (`story-branch`,
`synced`, `sync-conflict`, `story-branch-dropped`) join `KINDS` in `scripts/story/facts.js`.

## Reuse

- Base targeting: `ship --base` and `syncBase` (`scripts/ship/ship.js`, `base.js`) as they are; the PR's own
  `baseRefName` already picks `baseGate` and `localGate`'s base in `merge.js` and `merge-gate.js`.
- Part gate: `ready()` in `merge.js`, with a `part` flag that skips Look OK and the invariants gate and asks
  `approved` (as the train's `{ approved: true }` does).
- Tests-first: `branchCommits` / `testsFirst` (`scripts/checks/feature-tests.js`) with the fork point taken from the
  PR's base instead of `branches.base` (one parameter); `testOnly` for sync merges.
- Parts: `parts`, `mergedPrs`, `notePartial`, `stillOpen` (`scripts/story/extras.js`).
- Rule: the screen-file matcher of `scripts/lib/ui-targets.js` and the card Files reader of the route rule
  (`scripts/story/route.js`).
- Guard: `branches()` / `isProtected` (`scripts/lib/branches.js`) feeding `scripts/git-guard.js`.
- Retention: `state.retentionDays` and `scripts/lib/retention.js`'s age test; cleanup in skill `project-cleanup`.
- New: none exists for a GitHub-side branch merge or ref creation; `scripts/ship/story-branch.js` (open, sync,
  drop list) over `scripts/lib/gh.js`.

## Touches

`scripts/ship/ship.js` (default base, finish rules, no push of a story branch), `merge.js` (part gate, sync after
merge), `train.js` (final PR alone, sync after a group), `merge-gate.js` (no audit on a part), `scripts/checks/
feature-tests.js` (fork point, final-PR rule), `scripts/lib/branches.js` and `scripts/git-guard.js` (guard),
`scripts/story/extras.js`, `watcher.js`, `facts.js`, `cli.js`, `cli-cards.js` (setting, brief, partial merges,
kinds), `scripts/story/orchestrate.js` and the sweep (dropped branches, conflict steps), skills orchestrate
(`notice.md`, `batch.md`, `job-card.md`), `ship-a-branch`, `project-cleanup`, `worktree` (base = story branch),
`README.md`, the `## Status` of `docs/specs/trickster.md` (net 0 lines).

## Failure modes

- GitHub unreachable at opening or sync: nothing recorded, the step retried at the next merge or brief; a part
  brief without its story branch refuses (never falls back to the base).
- Sync conflict and the pr-shipper also fails (tests red after the resolution): the second fix round's red is the
  needs-you line, as for a CHANGES.
- The base moves while a sync PR is open: the next sync after it merges catches up; the finish refuses meanwhile.
- A part PR whose story branch was dropped: closed at the drop; one opened later refuses at merge (`#<id>'s story
  branch was dropped`).
- A story branch deleted on GitHub by hand: the brief, ship and sync name it missing; `story branch <id> --sync`
  says so; the story's `link.storyBranch` stays for the owner to decide.
- Two clones: the story branch carries the clone's ref (`story/a-7-…`), so names never collide; each clone's
  orchestrator syncs only its own stories' branches.
- The setting flipped while a part is in review (before any merge): the next brief takes the new base; an open part
  PR keeps its base and is retargeted by pr-shipper (`gh pr edit --base`), its branch synced with the new base.

## Known limits

- GitHub only: the refs and merges APIs. A project without GitHub keeps today's flow (the setting is refused there
  with that reason).
- A long-lived branch drifts: syncs keep it current, but a large story still meets larger conflicts than a short
  branch would; that cost is accepted for experimental stories only.
- Part merges are one at a time (no train into a story branch): a story's parts rarely queue together.
- The part gate skips the audit ratchet; a part may raise a finding that the final PR's audit then blocks.
- `ui.files` read from card Files at save time: a story whose screen files appear only after its first merge keeps
  its frozen setting.

## Spec values

- Branch name: `story/<ref>-<slug>` (`<slug>` from `trickster story pr-name`); sync branch `chore/<ref>-sync-<n>`.
- Setting: `trickster story set <id> --story-branch on|off|auto`; field `storyBranch: "on" | "off"`, absent = rule.
- Rule: kind `feature` and size `L`, or a card file matching `ui.files`; frozen at the first part's merge.
- Hand-by-hand sync: `trickster story branch <id> --sync`; `trickster story branch <id>` prints the branch, parts
  merged of total, commits behind the base, the last sync.
- Sync message: `Sync <base> into <story branch>`. Conflict: at most 2 card-reviewer rounds, then one needs-you line.
- Keep after drop: `state.retentionDays` (30 by default) from the drop.

## Test plan

Rules, `test/story-branches.test.js` (failing first: the module and fields are missing):
1. Rule: feature L → on; feature M with a card file matching `ui.files` → on; feature M, no screen file → off; no
   `ui` → only the size; an owner `off` beats the rule; frozen after a `merged` fact.
2. Switch: `story set --story-branch on` before any merge → saved; after a part's `merged` → refused with the message
   of Behaviour 2; from an agent → a proposal, nothing changed.
3. Base pick: ship's default base is `link.storyBranch` for a part, `branches.base` for a normal story.
4. Part gate: no `approved` at the part head → refused; risky part without security APPROVED → refused; no audit,
   Look OK or Version commit asked.
5. Tests-first fork point: a part's commits counted from the story branch, not the base; final PR: part merges with
   facts, sync merges and test-only commits pass; a direct code commit on the story branch refuses naming it.
6. Retention: `until` from `state.retentionDays`; a branch past `until` listed, one before not.
7. Guard: a commit, local merge and push on a `story/…` branch refused by `scripts/git-guard.js`, with no story
   list present too (the name alone).
Journey, `test/journeys/story-branches.test.js` (fake gh with the refs and merges APIs, temp repos with spaces and
non-ASCII letters; failing first):
1. Open: the first brief creates the branch at the base's sha, records `story-branch`; a second brief reuses it.
2. Spec and part: the spec ship opens the branch and a PR into it, merged without tests-first, setting not frozen;
   ship opens a part PR into the story branch; `merge` merges it, in Away too; the story stays open (`part 1 of
   2`), not done.
3. Sync clean: a merge into the base syncs every open story branch (fake gh records one merges call each, in story
   order), `synced` recorded; the merge itself is green even when a sync call fails.
4. Sync conflict: the merges API answers 409 → `sync-conflict` and the story step; no needs-you line until a second
   CHANGES fact.
5. Finish: ship refused without `look-ok --by you`, refused when behind the base, then opens one PR into the base;
   no push of the story branch (the fake remote's ref unchanged); merge refused without the whole-story `approved`,
   and without the security APPROVED when a part was risky; green → `merged` into the base, story done.
6. Train: the final PR rides alone; part PRs are never picked.
7. Drop: delete records `story-branch-dropped` with `until`, closes open part PRs; cleanup lists the branch only
   after `until`, deletes it after the yes.
Normal stories unchanged: today's `test/journeys/merge-train.test.js` and `test/journeys/story.test.js` stay green.
Test files: `test/story-branches.test.js`, `test/journeys/story-branches.test.js`.

## Parts

Built in ordered parts, one green part at a time (this story itself merges into the base part by part: it builds the
feature, so it cannot use it).
1. Setting and opening: the field, the rule, `story set --story-branch`, `story show`, the brief's opening, the guard
   (rules 1, 2, 7; journey 1).
2. Spec and parts into the story branch: the spec ship, ship's base, the part gate, the tests-first fork point,
   partial merges in the watcher (rules 3-5; journey 2, 6's part half).
3. Sync: after merges and by hand, the conflict hand-off, the orchestrate skill's lines (journeys 3, 4).
4. Finish, drop and cleanup: the look, the finish ship, the final gate, the train rule, the drop and the sweep, the
   cleanup skill (rule 6; journeys 5, 6's final half, 7).

## Status

Spec written 01-12 from the owner's decisions; Q1-Q4 answered by the owner 01-12 (decisions 7-10). Next: the spec
review, then part 1's tests first.
