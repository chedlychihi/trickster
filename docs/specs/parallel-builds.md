<!-- template: spec v3 -->
# Spec: parallel builds without late conflicts (story #742)

Route: normal (rules, small product code). Owner decisions 06-12 applied (open PR blocks; sync conflict resumes the
builder; no Touches is refused). Goal: build and open PRs in parallel without conflicts or slow checks after approval;
at most the last one or two PRs need an update. Review round 1 applied (head 154af10d).

## End state

What exists when this is built; Contract and Test plan are derived from it.

- Start check (kinds 1, 5). The two start points are `story card save` and `story card brief` (`cli-cards.js`; the
  check lives in `scripts/story/overlap.js`, over `clashesOf` in `planner.js`). Both call `startCheck`, which scans
  the other in-flight stories (`scan`: `{ other, file, branch }` per clash); it prints a warning (`warn`) or
  exits 1 (`refuse`), by `planner.overlap`. About 40 lines. No new start command, no `overlapOf`.
- Shared branch. The refusal names `trickster story set <id> --parent <other>` (the part keeps the parent's spec; its
  base is the Part base in `scripts/ship/story-branch.js`) and `story merge <from> <into>` when both stories exist
  already (`cli.js`). No `story group`. One PR, ordered parts.
- Catch-up after a merge (kind 3). A new `scripts/ship/base-sync.js` (about 60 lines) and the command
  `trickster story catch-up`, run by the ORCHESTRATOR after each merge. It calls `syncBase(root, base, { abort: true })`
  on each open story branch (worktree), never pushes, and reports. Then the orchestrator re-ships (ship's own
  `syncBase` finds `behind: 0`, so the base is merged once, not twice). The builder does not watch the base.
- `syncBase` (`scripts/ship/base.js`) gains `{ abort }`. Without it nothing changes: a conflict stays open for the
  builder (`ship.js` stops 3 and relies on that). With it a conflicting merge ends with `git merge --abort` and the
  worktree as before.
- Delta review (kind 3). Owner: the orchestrator launches `card-reviewer` (and `security-reviewer` on the risky route,
  which needs both verdicts at the new sha, `scripts/hooks/review-settle.js`) with a delta brief: the base merge's
  own diff only. The verdict is the usual fact at the new head sha; the approval never carries over (it binds to the
  sha). New CI run per new head. A clean merge never skips the review or the check.
- Docs: `skills/orchestrate` (`SKILL.md`, `notice.md:8`) and `docs/rules/team-playbook.md`: run `story catch-up` after
  each merge; related small stories on one PR in ordered parts; with 2 or more ready PRs use the train; while a local
  merge or check gate runs, no builder or test-writer runs tests; merge the most-clashing PR first (one line).
- Reused. `clashesOf`, `scan`, `syncBase`, `story-branch.js`, `withLock`, `acquireHeavy`. The train
  (`merge-train.md`, #702) already rebuilds the rest of a group when the base moves; it lands 2 or more ready PRs as one
  tested group. #737 (fallback lane reuse, PR #258) is merged: a catch-up head re-uses saved green lanes. #739 reuses
  the catch-up step if it needs a branch brought up to date. Done elsewhere: #668 changelog fragments, #667 lane lines,
  #733 one gate on the Version commit.
- Removed. The hand rule "never two agents on the same files" (`notice.md:8`) as the only guard; the warn-only card-save
  behaviour (default flips to refuse); the `Never a refusal` comment in `cli-cards.js`.

## Spec values

Config keys with defaults; none is a literal in code. `planner.*` in `scripts/lib/config-planner.js`; `merge.*` in a new
`scripts/lib/config-merge.js` (`config.js` is near its line limit, so it only requires it, replacing the two inline `merge` calls; `trainMax` and `trainWaitMinutes` move there unchanged).
1. `planner.overlap`: `"refuse"` (default) or `"warn"`. Changes only the start check; no value touches merge-time
   conflict checks, CI, the review, the approval binding or the delta review.
2. `planner.overlapGranularity`: `"file"` (default) or `"folder"` (the file's own folder: `dirname`; a root file clashes
   only with itself).
3. `planner.sharedFiles`: exists, default `["README.md", "CHANGELOG.md"]`; never counted. A project's own hot files (a config or version file nearly every branch changes) belong here; this repo adds `trickster.config.json`, `package.json` and `.claude-plugin/plugin.json`.
4. `planner.requireTouches`: `true` (default): no `Touches:` and no card Files is refused; `false` starts it.
5. `planner.groupSmall`: `true` (default): the refusal offers the shared branch; `false` only refuses.
6. `merge.syncMax`: 6. At most this many branches are caught up per merge; the rest are named.
7. `merge.syncScope`: `"touching"` (default; owner, 06-12: only branches whose files meet the merged files; the rest
   sync at ship, as today), `"all"` (every open branch) or `"none"` (#866: the catch-up prints `skipped: syncScope none` and merges main
   into no branch; with `merge.behindOk: "clean"` the merge needs no catch-up, docs/specs/merge-without-catch-up.md).
8. `merge.syncTimeoutSeconds`: 60. The most the catch-up polls `origin/<base>` for the merged sha (replaces a fixed wait).
9. Not settings (stay literal): a conflicted catch-up merge is aborted and never pushed; the head sha binds the
   approval; the delta review runs after every base merge that changes the head.

## Touches

**Files and callers**: `scripts/story/overlap.js` (`scan`, `startCheck`; `filesIn` stays in `specs.js` and is imported; callers: the
  `save` and `brief` handlers of `cli-cards.js`); `scripts/story/cli-cards.js` (the `Never a refusal` comment too); `scripts/story/cli-more.js` (`COMMANDS`: `catch-up`; the `plan` handler: the
  no-Touches line); `scripts/story/cli.js` (usage header only; stays under 260 lines);
  `scripts/story/planner.js` (`clashesOf`; folders; `plan --path` Clashes output now includes glob
  clashes); `scripts/ship/base.js` (`syncBase`, callers in `ship.js` and a new `base-sync.js`);
  `scripts/ship/ship.js` (changed files outside the declared Touches);
  `scripts/lib/config.js` (the two inline merges use `config-merge.js`); `scripts/lib/config-planner.js` (new keys, enums);
  new `scripts/lib/config-merge.js`, `scripts/ship/base-sync.js`; `skills/orchestrate/SKILL.md`, `notice.md`;
  `docs/rules/team-playbook.md`; `docs/changes/`.
**Old tests**: `test/journeys/story.test.js` ("card save (#326)": warns, exit 0; the default flips to refuse,
  so that row changes or runs under `planner.overlap=warn`; the intended change, named in the report);
  `test/planner.test.js` and `test/specs.test.js` (glob rows and `plan --path` Clashes lines change, as globs now
  clash); callers of `syncBase`, unchanged by design: `test/remote-refs.test.js`, `test/ship-approvals.test.js`
  and every ship test that merges a conflicting base.
**Lanes**: ship, story, config. **Build items**: 8 (keys, start check, touches rules, abort option, catch-up, delta
  brief, docs, old-test updates).
**In flight**: #702 (train on GitHub) edits `train.js` only; #739 may call the catch-up step.

## Touches semantics

Declared files are the spec's `Touches` plus the card's `Files`, plain paths and globs.
- Glob: today skipped (`isGlob` in `scan`, `overlap.js`; `filesIn` in `specs.js`), so `scripts/**` never
  clashed. Now both drop that filter and match with `Cards.covers` (`covers` in `cards.js`: a file, `dir/`, `dir/**`, a `*`
  glob). Only one new rule: a pattern with no literal first folder (`**/*.js`, `*.md`) is refused as too wide.
- In-flight files are the declared files plus the files the branch really changed (`git diff --name-only <base>...<branch>`),
  so a story with no Touches, or started under `requireTouches=false`, is still seen once it has commits.
- Files changed but never declared: at ship, a changed file outside the declared Touches that another in-flight story
  declares stops the ship (exit 2, before the push) with `Undeclared change: <file> is declared by #<other>; #<id>
  did not declare it. Add it to Touches or put both stories on one branch`; an undeclared file nobody else declares
  only prints a note. Under `planner.overlap=warn` the same line is printed as a warning and the ship goes on.
- Two starts at once: the check and the branch open run under `withLock` (`scripts/lib/artifacts`) on
  `<store.dir>/story-start`, as `story-branch.js` locks `story-branch-<id>`; the second waits, then sees the first.
- In flight: from the branch open until the PR is merged or closed (an open PR keeps blocking). A group whose part 1
  merged leaves part 1 out; the later parts stay in flight.
- Old cards without Touches: every run of `story plan --path` (no marker; the line vanishes when none is left) prints
  one line "N open stories declare no Touches: #a, #b", read from `specSources`, which already knows each story's
  files. The count today: not counted by hand.

Known limit: a card path containing a space is split by `Cards.pathsIn` into words, so such a story reads as "declares no
Touches" (or a clash on the first word only); name such files by their folder.

## Alternatives and non-goals

Rejected: approval that survives a clean base merge (a clean merge can change behaviour); a daemon watcher; code that
orders merges (one playbook line); a builder that watches the base; a fixed wait after a merge. Non-goal: any change to
a gate. Nothing reaches the base without the required check green on exactly that content.

## Design probe

Uncovered: files changed but never declared; a no-Touches story already running; two starts at once; a glob like `scripts/**`.
General form: one in-flight set (declared and really changed files) feeds the start check, the ship check and the catch-up.
Wins: a clash is found at the start or the first merge, while the builder has context; one catch-up replaces N manual syncs.
Cost: about 100 lines of code, eight config keys, one lock; a stricter default (refuse) that old cards must meet once.
Changeability: `planner.overlap`, `planner.requireTouches` and `merge.syncScope` change the rule without code; safety stays literal.

## Rollout

One PR in two ordered parts. Part 1: docs and config keys (rules, `config-merge.js`, `config-planner.js`, schema tests,
the old-test updates for the flipped default). Part 2: touches rules in `scan`, the start refusal, the
`syncBase` abort option, `base-sync.js`, `story catch-up`, the ship-time check. Old cards need Touches once; the
plan line (above) lists them on every run. The keys are optional with defaults in code: no config FORMAT bump, no
`migrations.js` step, no key written by `trickster update`. The default flip (warn to refuse, no Touches refused) hits
this repo at once; `planner.overlap=warn` (and `planner.requireTouches=false`) undoes it. A project lists its own shared hot
files in `planner.sharedFiles` before the first start (this repo does, in its config).

## Contract

1. `story card save` and `card brief`: `startCheck` (over `scan`) gets `{ other, file, branch }` per clash. `refuse`: exit 1
   with `refused: #<other> declares <file>; put #<id> on its branch: trickster story set <id> --parent <other>`.
   `warn`: the same line as a warning, exit 0. No Touches and no Files, `requireTouches=true`: `refused: #<id> declares
   no Touches; add a "Touches: <files>" line to its spec or card Files, then run again`.
2. `syncBase(root, base, { abort })`: abort ends a conflicting merge with `git merge --abort` and returns
   `{ behind, conflicts }`; default unchanged.
3. `story catch-up --merged <sha>`: registered in `cli-more.js` `COMMANDS` and the `cli.js` usage header. Each story's
   base is the base its open PR targets (`gh pr list --json baseRefName,state`: a Part story's PR targets its parent's
   story branch, else `branches.base`); open or closed state comes from the same call (a closed PR is skipped). Per
   base: `git fetch origin <base>`, then poll (fetch again) until `git merge-base --is-ancestor <sha> origin/<base>`
   holds or `merge.syncTimeoutSeconds` passes (exit 1, nothing synced). The merged files (for `syncScope=touching`)
   are `git diff --name-only <sha>^ <sha>`; a branch meets them when `Cards.covers` matches one of its in-flight files.
   Open branches map to worktrees by `git worktree list --porcelain` (paths compared with `fs.realpathSync.native`);
   a branch with no worktree prints `#<id> skipped: no worktree` (ship syncs it later). Before any merge, a dirty
   worktree (`git status --porcelain`) is left alone and makes the exit non-zero; the rest are still synced. Then,
   by story id (oldest first), up to `merge.syncMax`: `syncBase(..., { abort: true })`. Lines: `#252 updated <old9>..<new9>`,
   `#256 conflict: <files>`, `#258 skipped: PR closed`, `#259 skipped: merge in progress`; then "base moved: 3
   branches updated, 1 conflict". Exit code: 0 when branches were updated, skipped (no worktree, closed PR, merge in
   progress, out of scope) or in conflict; 1 when the base never holds the sha; non-zero only for a dirty worktree.
4. A clean catch-up: the orchestrator re-ships and launches the delta review. The delta brief is built by the
   orchestrator (skill text, a doc check): the diff is `git diff <new>^1 <new>` (the base merge's own diff; `<new>` is
   printed by the catch-up line). A conflict: it resumes that story's builder with the file names, one round, then
   re-ships. A too-wide glob: `refused: "<glob>" in #<id> is too wide; name folders or files`.

## Test plan

Real git folders (names with spaces and non-ASCII letters; children stopped); `gh` is `test/helpers/fake-gh.js` (open and
closed PR states); the catch-up wait uses an injected clock (`test/helpers/ci-clock.js` style), no real wait.
1. Refusal: two cards share a file; `card save` and `card brief` of the second exit 1 naming the story, file and the
   `--parent` command; a shared file (`CHANGELOG.md`) and disjoint files do not clash.
2. `planner.overlap=warn`: same pair, exit 0 with the line; an unknown value is refused by the schema.
3. Granularity: `folder` clashes two files in one folder; `file` does not; a root file clashes only with itself.
4. In flight: an open PR (fake gh) blocks; a closed or merged story does not; a group whose part 1 merged leaves it out.
5. Globs: `scripts/**` clashes with `scripts/a.js`; `**/*.js` is refused as too wide.
6. No Touches: refused with the message of Contract 1; `requireTouches=false` starts it, and once its branch has commits
   a second story on one of its changed files is refused.
7. Ship check: a changed undeclared file another story declares stops the ship (one line); one nobody declares only notes.
8. Race: two starts at once on one file under the lock: exactly one starts.
9. `syncBase`: default conflicting merge stays open (ship exit 3 unchanged, the old ship tests pass); `{ abort: true }`
   leaves `git status` clean and returns the files.
10. Catch-up: two branches, one clean, one conflicting: new head, nothing pushed, conflict named, exit 0; in-progress
    merge, a closed PR and a branch with no worktree are skipped with their lines (`skipped: ...`), exit 0; a dirty
    worktree exits non-zero, the rest synced.
11. Catch-up wait: the base does not hold the sha until the injected clock passes `syncTimeoutSeconds`: exit 1, nothing
    synced; `syncMax=1` syncs one and names the other; the default scope skips a branch with no shared file and
    `syncScope=all` syncs it.
12. Ship after catch-up: `syncBase` reports `behind: 0` (one merge, not two).
13. `planner.groupSmall=false`: the refusal omits the `--parent` offer.
14. Plan line: `plan --path` prints "N open stories declare no Touches" on every run while one lacks it, and not when
    none does.
15. Part story: catch-up reads its PR base from the fake gh `pr list` (`baseRefName`, state open and closed) and
    fetches and polls that base.
16. Ship stop: an undeclared changed file another story declares exits 2 with the Contract line; under
    `planner.overlap=warn` it warns and ships on; a too-wide glob is refused with its message; a branch with no
    worktree is skipped.
17. Docs (doc check): `skills/orchestrate` and `team-playbook.md` carry the catch-up step, the delta brief
    (`git diff <new>^1 <new>`, and the risky route's two verdicts), the group rule and the gate-load rule.
18. Config: each new key has a default and a schema entry (`config-merge.js` keeps `trainMax`, `trainWaitMinutes`).

## Status

Spec revised 06-12-2026 (review rounds 1 and 2). Tests first: d357ef89 (failing). Built 06-12-2026: config keys, start check, ship check, `syncBase` abort, `story catch-up`, docs. Open: paths with a space in a card (see the build report).
Owner decision 06-12: `merge.syncScope` defaults to `touching` (a branch with no shared file gains nothing from an
early catch-up and would cost a CI run and a delta review). No open questions.
