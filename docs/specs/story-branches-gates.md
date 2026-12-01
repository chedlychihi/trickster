# Story branches: gates and safety rules (story #408)

The gate detail of `docs/specs/story-branches.md` that does not fit its size limit. That spec's owner decisions win;
its Behaviour steps point here (G1-G16). Builds with #353 (tests-written per branch, the docs-only rule) and #396
(risky approval after ship's sync); where they land first, these rules reuse their code.

## Terms

- Story branch name: a branch whose name starts with `story/`, compared case-insensitively (`isStoryBranch(name)` in
  `scripts/lib/branches.js`, a name test of its own, not part of `isProtected`).
- Linked story branch of a PR: the PR's story (`linkedStory`, from its head branch) has `link.storyBranch`, the PR's
  `baseRefName` equals it exactly, it passes `isStoryBranch`, it is not `branches.base` nor in
  `branches(config).protected`, the story has no `story-branch-dropped` fact for it, and the PR is not from a fork
  (`isCrossRepository` false). `link.storyBranch` is checked the same way when it is written; a failing name refuses.
- Docs only (the #353 rule, reused): every first-parent commit and the whole merge-base..head diff are docs, with no
  code extension under `docs/` (`isCodeFile` false and `isTestFile` false for every file), read from the fetched PR
  head; never from the branch prefix, the subject or the card. Sync merges of the PR's own base are skipped as in
  `branchCommits`.
- PR kind into a story branch, written on its `merged` fact as `gate: spec | part | sync` by `merge.js` only: `spec`
  is a docs-only PR from the story's spec branch (`link.branch`), `sync` a PR from `chore/<ref>-sync-<n>`, `part`
  every other PR. Only `gate: part` counts toward `parts` and `mergedPrs` (`notePartial`, `stillOpen`).

## Gate selection

G1. Part gate only for a PR into its linked story branch (Terms); any other PR into a `story/…` branch, a dropped
    one, an unlinked one, a fork's or one into a base-named branch, takes the full gate of today (it fails safe).
G2. Into the base: `merge <pr>` and the train refuse a PR into `branches.base` whose head passes `isStoryBranch` or
    whose story has `link.storyBranch`, unless its head is exactly `link.storyBranch` and it passes the final gate
    (G10). `ship` on a story with `link.storyBranch` refuses any `--base` but that branch (`<ref>'s parts go into
    <story branch>`); the one retarget is the off switch before the first part merge, which removes the link first.
G3. Away: `merge <pr>` reads the PR before its Away check; in Away it merges only a PR into its linked story branch
    (spec, part and sync kinds) through the complete gate of its kind; the final PR and every PR into the base stay
    refused in Away as today. The train never takes a PR whose head passes `isStoryBranch` (in any mode): the final
    PR merges only through `merge <pr>`.
G4. Gate rules come from the base: the part, spec and sync gates read config and PR template from
    `baseGate(root, config.branches.base)`, never from the story branch; the story branch is only the merge target
    and `localGate`'s temp-merge base. A part that edits `trickster.config.json` on the story branch changes no gate
    until the final PR lands it in the base.

## The part gate (Behaviour 6)

G5. Review at the head: `verdictAt(card-reviewer, <PR head>) === APPROVED`, and when the part's route is risky also
    `verdictAt(security-reviewer, <PR head>) === APPROVED`; never the story's `approved` fact (it carries no sha).
G6. Tests-first per part: `checkFeatureTests` at the fetched PR head, the fork taken from the story branch; the
    `tests-written` fact counts only when its commit is a `Tests first:` commit inside this part's fork..head. Another
    part's fact never passes it.
G7. Spec PR (`gate: spec`): docs only (Terms), so no tests-first and no security verdict even on a risky story; the
    card-reviewer verdict at the head stays. Not docs only: it takes the part gate in full. Its merge does not count as
    a part and does not freeze the setting.
G8. Sync PR (`gate: sync`): its branch holds one merge commit whose first parent is a story-branch commit and whose
    second parent a base commit, plus fix commits; the gate runs `git merge-tree --write-tree --name-only` on those
    two parents for the conflicted files, and refuses any file of the head that differs from both parents and is not
    in that list (`sync PR #n changes <file> outside the conflict`). The conflicted files are written on the
    `sync-conflict` fact for the reviewer. Tests-first is not asked; the card-reviewer verdict at the head is.
G9. Each `merged` fact into a story branch keeps `gate`, `part: n` (part only), the part's `route`, the PR head sha
    and the Tests-first commit; `merge.js` is its only writer for `gate`. The watcher's reconcile of a merge made
    elsewhere (GitHub's page, `gh api`) records `merged` without `gate`; such a merge never passes G11.

## The final PR (Behaviour 9)

G10. The final gate (one function, called by `merge <pr>`; the train never calls it, G3): today's full gate, plus
     `verdictAt(card-reviewer, <head>) === APPROVED` from a review of `origin/<base>...<story branch>` started with
     the story branch as the agent's branch (`agent-started`), plus G11-G13.
G11. Tests-first by sha: each first-parent commit C of the story branch since its fork from the base is one of:
     a spec merge (second parent = the head of a `merged` fact with `gate: spec`, and C^1..C docs only); a part
     merge (second parent = the head of a `merged` fact with `gate: part` whose Tests-first commit is an ancestor of
     that head and not of C^1); a sync PR merge (`gate: sync`); a clean sync (C equals a `synced` fact's sha, its
     second parent in the base); a test-only commit; or the last commit only, the dev channel's Version commit
     (G14). Anything else refuses naming C. `cheap-gates.js` and `tool-facts.js` use this rule on a story head and
     record no `tests-written` there.
G12. The accept is pinned: `look-ok --by you` on a story-branch story records the story branch's origin sha; the
     finish and the final gate ask it equal to the story branch's head (any later part or sync merge voids it),
     whatever `ui.lookStep` says.
G13. Risky: the security-reviewer's APPROVED at the head is asked when any `merged` fact of the story branch has
     `route: risky`, or the route rule run over `origin/<base>...<story branch>` with the base's config is risky.
G14. Version commit (dev channel): `dev-release.js` commits the version on the final PR's head as today (the head is
     a story branch, not protected: `isStoryBranch` stays out of `isProtected`). It is the one trickster write to a
     story branch outside GitHub's APIs; G11 accepts it only as the last commit, touching version files only.

## Writes outside the gates

G15. Agent writes: `scripts/hooks/git-flags.js` refuses an agent's `gh api` call that writes (`-X`/`--method` POST,
     PUT, PATCH, DELETE, or `-f`/`-F` fields) to `…/git/refs…` or `…/merges`; trickster's own `execFile` calls do not
     pass the hook. `settings-deny.js` adds deny rules for pushing `story/*` (`git push * story/*`,
     `git push * :story/*`, `--delete` of a `story/…` ref). The guard also refuses a pre-push that deletes
     `refs/heads/story/…`.
G16. Cleanup deletes only a branch named in this clone's `story-branch` fact, only when origin's sha equals its
     `story-branch-dropped` sha (dropped) or the base contains it (merged), and only after the owner's yes; an
     unrecorded `story/…` branch is never deleted, a moved one is listed with `moved since the drop` and kept.

## Smaller rules (lows)

- Branch name: the slug is `[a-z0-9-]` only, at most 40 characters, and `git check-ref-format --branch` passes before
  the refs API call.
- Finish ship: refuses when the local story-branch head differs from origin's; never runs `syncBase` on a story
  branch (a local merge); the light check's secret scan covers the whole `origin/<base>...<story branch>` diff.
- Sync API answers: 201 merged (record `synced` with the returned sha), 204 nothing to merge (no fact), 409 conflict
  (G8 path); 403 or 422 (a GitHub ruleset or permission) is a failure, never a conflict: a story step names it.
- Ship's own pre-push audit (`auditChanged`) stays on a part, against the story branch's baselines; only `merge`'s
  audit ratchet is skipped on a part.
- Known limit: a sync resolution may carry any code inside the conflicted files; the card-reviewer and the final
  whole-story review are what catch it.

## Test plan

Rules, `test/story-branch-gates.test.js` (failing first):
1. G1: a PR into an unlinked `story/x`, into a dropped story branch, from a fork, and with `link.storyBranch` equal to
   the base each get the full gate; `link.storyBranch` set to `main` is refused when written.
2. G2: a part PR retargeted to the base is refused; a PR from a dropped or unlinked `story/…` head into the base is
   refused; `ship --base main` on a story-branch part is refused.
3. G3: in Away, a part PR into its linked branch merges; the final PR, a normal PR into the base and a PR into an
   unlinked `story/…` are refused; `merge --train` in Away and Normal leaves the final PR out.
4. G4: a merged part that weakens `trickster.config.json` on the story branch leaves the next part's gate unchanged.
5. G5: part 2 with only part 1's card-reviewer APPROVED (another sha) is refused; a risky part without the security
   APPROVED at its head is refused.
6. G6: part 2 with no `Tests first:` commit of its own but part 1's `tests-written` fact is refused.
7. G7: a spec PR with a `.js` file, or a code extension under `docs/`, takes tests-first and is refused; a docs-only
   spec PR merges with no security verdict on a risky story and does not count as a part.
8. G8: a sync resolution editing a file outside the conflict set is refused; one inside it passes.
9. G9 and parts: spec and sync merges do not raise `mergedPrs`; with `parts: 2` and one part merged the finish refuses.
10. G10: the final PR with only part approvals is refused; with the whole-story APPROVED at its head it passes.
11. G11: a GitHub-page or watcher-recorded merge on the story branch and a `gh api` merge of a non-part branch are
    refused at the final, naming the commit; spec, part, sync, test-only and a trailing Version commit pass.
12. G12: a look-ok followed by a part merge makes the finish and the final gate refuse; with `ui.lookStep` off the
    finish still asks the look-ok.
13. G13: a story diff touching `runtime.protected` with a non-risky current route asks the security APPROVED.
14. G14: on `channel: dev` the final PR gets its Version commit on the story branch head and its tag.
15. G15: an agent's `gh api -X POST …/git/refs`, `gh api …/merges -f base=story/x` and `git push origin :story/x` are
    refused; a commit on `Story/x` is refused (case).
16. G16: cleanup never deletes an unrecorded `story/…` branch, nor a dropped branch whose sha moved.
17. Lows: a slug with `..` or spaces is cleaned before the refs call; the finish refuses when local and origin heads
    differ; a secret reached only through the story diff makes the finish refuse; a 403 from the merges API is a
    failure step, not `sync-conflict`.
Journey races (in `test/journeys/story-branches.test.js`): a sync while a part merges (both land, one `synced` per
201); two `story branch --sync` at once (the second gets 204, no second fact); the base moving while a sync PR is open
(the finish refuses until the next sync).

## Writer's choices for review

- M1 vs decision 7: the `story/` name stays the guard (decision 7); the lighter gate needs the linked story branch
  (G1), so a project's own `story/…` branches are guarded but get the full gate.
- The train never takes the final PR (G3), instead of "alone as High-risk": the train has no final-gate input.
- Turning the setting off after the spec merged into the story branch counts as a drop (30-day keep); the spec branch
  then ships into the base as a normal spec PR.
- Version commit carve-out (G14) instead of a separate finish branch: one write, accepted by G11 only as the last.
- Sync PR scope by `git merge-tree` on the gate side (G8), not trusted from the pr-shipper's report.
- Ship's pre-push audit stays on parts (smaller change than skipping it).
