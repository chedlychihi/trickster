<!-- template: spec -->
# Feature spec: the spec-aware planner (story #326, with #317 folded in)

Feature: `trickster story plan --path` reads each path story's spec and saved job card: the files it changes, the
  stories it depends on and the config FORMAT it claims. A `Depends on #N` line ranks the story after #N; two path
  stories that change the same file or claim the same FORMAT print a `Clashes` line before any agent starts. `story
  card save` warns when a card's Files overlap another open branch's card or spec. With #317: a story whose PR merged
  is never on the path; a story in progress is always on it. Extends `docs/specs/planner.md` (#87).
Goal: clashes are seen at plan time, not at merge time. On 28-11 three were missed: #300 and #313 both claimed config
  FORMAT 4; #300 depends on #313 parts 2 and 3, which no `after` link said; #227 and #313 changed the same rule files.
  And the path ranked merged-not-moved stories (#223, #229, #283) as work while it left #313, then in progress, off.
Who: the owner and every collaborator running `story plan --path` or the board sweep; the orchestrator and builders
  saving a job card.
Flow:
  1. `story plan --path` (and `story sweep`, which prints the same Path text) gathers, for every open story (not
     Done, Inbox or on hold, as `isOpen`), its spec sources:
     - its spec files: every `docs/specs/*.md` whose first `# ` heading names `#<id>` (not `#<id>` followed by a
       digit). Read from the story's branch, else from the base branch (`config.branches.base`), through git with
       argument arrays (see Git reads). The story's branch: `item.link.branch` when set; else the branch git finds
       by its name, `<prefix>/<refOf(id, clone)>-…` (the shape of `branchName`, `scripts/story/clone.js:45`;
       matched on the prefix and ref, never the slug), local first, then `origin/`; several matches: the local one,
       then the newest commit. None: the base branch. Tonight's #300 (`link: {}`, its spec only on the local branch
       `docs/a-300-work-router`) is found this way;
     - its saved job card (`readCard`), when there is one.
  2. From each source it reads:
     - files: the backticked paths (`pathsIn`, `scripts/story/cards.js`) of a spec's `Touches:` block (the label
       line and its indented lines) and of a card's `## Files` and `## Build` sections; never Spec values or other
       prose. A glob (`*`, `?`, `[`, `{`) is skipped. A file in `planner.sharedFiles` (see Settings) is skipped;
     - depends: every `#N` on a line that starts with `Depends on` (after indentation and an optional `- ` or
       `**`), to the end of that line and on its indented continuation lines; with or without a colon; part words
       ("parts 2 and 3") are ignored, the story id counts. Never inside `## Test plan` or `## Status`, never in a
       quote ("…" or `"…"`), never mid-line. An `After:` line does not count;
     - FORMAT claims: every `FORMAT <n>` and `to: <n>` (with or without backticks around `to: <n>`) read only from
       a spec's `Created / changed:` and `Touches:` blocks and its `## Migration` section (a heading that starts with
       Migration), and from a card's Files and Build; above the project's config `version`; outside quotes. A story
       claims each such n, not only its highest.
  3. Ranking: a depends id that names another open story ranks the story after it, exactly as an `after` link does
     (`rankPath`'s depth-first placing and its cycle report). A depends id that is Done, Inbox, on hold, merged,
     missing or the story itself is ignored. A depends that only repeats an `after` link counts once.
  4. Merged and in progress (#317):
     - merged: `merged(item)` (lifted out of `scripts/story/check-invariants.js:35` into a shared export, facts only:
       a `merged` fact for the story's `link.pr`) and no `startedAfter` (`planner.js:75`: an `agent-started` fact or
       a stage move past To do) after that fact. Merged stories leave `open` before ranking: they wait on nothing,
       block nothing, count in no `unblocks` and in no `offPath` `needed` set. They show under `Merged, not moved`
       with "#id (short name): PR #<n> merged: move it (story set <id> --stage done)", never on the path or Parked;
     - in progress: a story in Spec to Waiting merge (`IN_PROGRESS` of `planner.js`) that is not merged is always on
       the path, and so are its open waits (its `after` and depends stories), placed before it. The cap of 6 counts
       only the other stories. Bound: the in-progress stories + their waits + 6, finite since open stories are
       capped per main story (`stories.caps.openPerMain`); no second cap.
  5. Clashes: among path stories only, two stories clash when one's file covers the other's (`covers`, both ways)
     or both claim the same FORMAT n. One line per pair, after Postponed:
     "Clashes" then "  #a (short name) and #b (short name) both change <file>[, <file>, <file> and N more]" and
     "  #a (short name) and #b (short name) both claim config FORMAT <n>". The lower id is `#a`. A pair that already
     has an order (an `after` or depends link either way) still prints: it says the later one must rebase on the
     earlier.
  6. It never writes: no list, fact, card, branch, worktree or git ref changes; git runs read-only commands only.
  7. `story card save <id> <card.md>`: after the gates pass and the card is saved, its Files (`pathsIn` of the
     Files section, globs and shared files skipped) are compared with every other open story that has a branch
     (as Flow 1 finds it): its saved card's files and its spec files read from that branch. Each overlap prints
     one warning line on stderr, "Warning: #<id> (short name) on <branch> also changes <file>", and the save still
     exits 0. Never a refusal.
Settings: `planner.sharedFiles`, a list of paths that never count as a clash or a card-save overlap (owner 28-11);
  default `["README.md", "CHANGELOG.md"]`. This repo's `trickster.config.json` is not changed in the feature PR: the
  pinned copy refuses an unknown key (`scripts/lib/config.js:142`, `:255`), so its CLI and hooks would refuse main's
  config until `trickster update`. A follow-up PR adds `docs/specs/trickster.md` (every PR changes its Status) to
  this repo's list after the pin moves to the release with the key. Its schema goes in a new
  `scripts/lib/config-planner.js`, since `scripts/lib/config.js` is at 259 lines; `config.js` only spreads it
  in. An optional key with a default: older configs stay valid, so no FORMAT bump.
Shows in:
  - `story plan --path` and `story sweep` (Path section): `Merged, not moved` and `Clashes` sections, each only when
    it has lines; a `Specs not read: <reason>` line when git could not be run at all;
  - `story sweep --json`: the Path part gains `clashes: [{ a, b, files, format }]` and `merged: [ids]`;
  - chat: `skills/orchestrate/plan.md` shows the Clashes lines under the plan and asks the user to settle each one
    out loud in the Path question (order them with `story set <id> --after <other>`, or accept the rebase);
  - `story card save`: the warning lines;
  - the dashboard's `/sweep` page (`scripts/dashboard/sweep.js:7`) calls the pure `sweep` without sources: merged
    and in progress apply there, Depends on order and Clashes show only in the CLI (`plan --path`, `story sweep`).

## Git reads

- Per run: one `git for-each-ref --format=%(refname:short) refs/heads refs/remotes/origin` (with
  `%(committerdate:unix)` for the newest-commit tie) finds the branches of stories without `link.branch`.
- Per distinct ref: one `git grep -n -z -E "^# " <ref> -- docs/specs/` lists every spec's headings, parsed on the
  NUL separators; only files directly in `docs/specs/` ending in `.md` are kept (a filter in code: git's `*` would
  match `/`); the first match of each file is its first heading. Exit status 1 means "no specs on that ref", not an
  error. Then one `git show <ref>:<path>` per spec file that names a story. In practice one `git show` per story.
- A run-local cache (`Map` by ref and path) so a spec named by two stories, or read again for card save, costs one
  call. Nothing is cached across runs; no new state file.
- A branch ref that git does not know: `origin/<branch>`, then the base branch. A base branch git does not know:
  the cards only, and the line "Specs not read: base branch <base> not found".
- No git, or not a repository: the cards only, "Specs not read: <git's first error line>". Never a throw.
- Each git call has a 10 s timeout and runs in the project root (`fs.realpathSync.native`), `-c core.quotepath=off`
  so non-ASCII spec paths come back as they are. After the first timeout no more git call runs that run: the cards
  only, "Specs not read: git timed out after 10 s".

## Decided by the spec writer

- The git read's cost and cache: as Git reads above (one `git grep` per ref, one `git show` per spec, a run-local
  cache, no cache across runs, one `for-each-ref`); a missing branch falls back to `origin/<branch>`, then the
  base branch; the first timeout stops all reads for the run.
- A spec that names many stories (its first heading names several ids, as "#22, #74"): it counts for each of them;
  its depends exclude those ids; two stories never clash on a file or FORMAT that only that shared spec names (one
  spec, one plan). Other `#ids` in the body (history, examples) are ignored: only the first heading and `Depends on`.
- A story with several specs (#313: `self-maintaining-stories.md` and `-parts.md`): all of them count.
- "the base branch" is `config.branches.base`, not a literal `main` (project-neutral).
- The spec's `Touches:` block is its only file source: specs name their files there, not under a Files heading.
- FORMAT claims count only above the project's config `version` (the format it is on): "migrates FORMAT 2 to
  FORMAT 3" in a FORMAT 3 project claims nothing. Every such n counts (A claims 4, B claims 4 and 5: a clash on
  4), read only from the blocks Flow 2 names (a Status or Test plan mention claims nothing). A false clash costs
  one line; a missed one costs a merge.
- A depends line counts only at a line's start, outside Test plan, Status and quotes (review round 2): a mid-line one
  ("Open questions: none. Depends on #63") is missed on purpose; such specs move it to its own line.
- Merged reuses `merged(item)` facts only (no `gh` call, so the command stays offline) and `startedAfter`; a
  merged part of a story with a next part started stays on the path.
- "In progress" is the whole Spec to Waiting merge range of `planner.md` rule 3, not only Building; such stories and
  their waits are outside the cap of 6.
- `planner.sharedFiles` is an optional key with a default: no FORMAT bump and no `MIGRATIONS` step.
- A branch found by name: the local one first, then the newest commit.
- Only `Depends on` lines count, not the older `After:` lines of some specs (they mix merged and open work).
- One clash line per pair, at most 3 files then "and N more"; a pair with an order still prints.
- The card-save warning compares the card's Files only (not Build), against open stories with a branch only.
- The warning code lives outside `scripts/story/cards.js` (258 lines): the reads in a new `scripts/story/specs.js`.

## What is new code, what is a rule change

New code:
  - `scripts/story/specs.js` (new): `specSources(store, items)` → `Map(id → { files, depends, formats, specs,
    shared })` with the branch lookup, the git reads and the cache; `parseSource(text, kind)` pure (files,
    depends, formats; `kind` spec or card); `startCheck` (over `scan`, `scripts/story/overlap.js`) for card save.
  - `scripts/story/planner.js`: merged stories leave `open` first; `rankPath` takes `ctx.specs` (depends as waits;
    in progress and their waits past the cap); new pure `clashesOf(path, specs, { version, shared })` and
    `mergedOf(list, facts, clone)`; `planText` prints `Merged, not moved` and `Clashes`.
  - `scripts/story/check-invariants.js`: `merged(item)` lifted into a shared export (it keeps its `gh` PR state
    there; the planner passes no PRs, so facts only).
  - `scripts/lib/config-planner.js` (new): the `planner.sharedFiles` schema and default; `config.js` spreads it in.
  - `scripts/story/cli-more.js` (`plan --path`) and `scripts/story/sweep.js` (`pathOf`, `sweep`'s ctx): pass the
    sources; `pathOf` returns `clashes` and `merged`.
  - `scripts/story/cli-cards.js` (`card save`): the warnings after the save.
Rule changes (Markdown only):
  - `skills/orchestrate/plan.md`: the computed part names Depends on, Merged, not moved and Clashes; the plan in chat
    shows the Clashes lines; the Path question settles each one.
  - `skills/orchestrate/list.md` ("The sweep"): the Path question carries the Clashes.

## Comparable tools

- Bazel and Nx affected graphs: dependencies come from declared files, not from people; the planner takes them from
  the spec and card the same way, without a build graph.
- Merge queues (GitHub, Mergify): they catch file clashes at merge time; this moves the warning to plan time.
- Linear "blocked by": a declared relation only; `Depends on` here is read from the spec text, so no second place to
  keep it.

Touches: `scripts/story/specs.js` (new), `scripts/story/planner.js`, `scripts/story/cli-more.js`,
  `scripts/story/sweep.js`, `scripts/story/cli-cards.js`, `scripts/story/check-invariants.js`,
  `scripts/lib/config-planner.js` (new), `scripts/lib/config.js`,
  `skills/orchestrate/plan.md`, `skills/orchestrate/list.md`, `docs/specs/planner.md` (a line pointing here),
  `README.md`, `docs/specs/trickster.md` Status.
Reuse: `pathsIn` and `covers` (`cards.js`), `readCard`, `rankPath`'s placing and cycle report, `isOpen`,
  `shortName`, `startedAfter` (`planner.js`), `merged` (`check-invariants.js`), `refOf` and `branchName`'s shape
  (`clone.js`), `localIdOf` (`sync.js`), the facts reader, `config.branches.base`, `branches.prefixes` and
  `version`, the git runner the story scripts already use (argument arrays); skill `reuse-first` before `specs.js`.
Not included: writing `after` links from Depends on; refusing a card save; clashes off the path; reading `gh` for
  merged state; a cache file; parsing code imports; real merge conflicts via `git merge-tree` (a later story);
  the depends order and Clashes on the dashboard's `/sweep` page.
Open questions: none.

## Spec values

- Spec files: `docs/specs/*.md` (top folder only); first `# ` heading; id match `#<id>(?!\d)`.
- Files read: a spec's `Touches:` block; a card's `## Files` and `## Build`. Globs (`[*?[{]`) and
  `planner.sharedFiles` skipped.
- `planner.sharedFiles` default: `["README.md", "CHANGELOG.md"]`; this repo adds `docs/specs/trickster.md` in a
  follow-up PR, after the pin moves.
- The depends line: `^\s*(?:[-*]\s+)?(?:\*\*)?Depends on\b`, outside `## Test plan`, `## Status` and quotes; ids
  `#(\d+)` on it and on its indented continuation lines.
- FORMAT claims: `\bFORMAT (\d+)\b` and `\bto: (\d+)\b` in `Created / changed:`, `Touches:`, `## Migration…` (and a
  card's Files and Build), outside quotes; each n > config `version` counts.
- Branch by name: `<prefix>/<refOf(id, clone)>-` for each of `branches.prefixes`; local, then `origin/`; ties: local,
  then the newest commit.
- Path cap: 6 stories outside in progress and their waits; bound: in progress + their waits + 6.
- Git: one `for-each-ref` per run, one `git grep -z` per ref (exit 1: no specs), one `git show` per spec file; 10 s
  timeout each, the first timeout ends all reads; ref order branch, `origin/<branch>`, base.
- Clash line: one per pair, at most 3 files then "and N more"; the lower id first.
- Card save: warnings on stderr, exit 0.

## Test plan

Rules (unit, `test/planner.test.js` and a new `test/specs.test.js`, pure, fake list, facts and sources):
  - `parseSource`: files from a spec's Touches and a card's Files and Build, none from Spec values; a glob
    (`docs/specs/*.md`) and `README.md` (shared) are skipped; "Depends on: #313 parts 2 and 3" gives [313];
    a line-start "Depends on #63 (the heavy-job slot)" gives [63]; a mid-line one ("Open questions: none. Depends
    on #63"), a quoted one and one under `## Test plan` or `## Status` give nothing; a wrapped depends line's
    indented continuation counts; `#3130` is not `#313`; FORMAT 4 and `to: 4` in a `## Migration` section give 4;
    "FORMAT 4 and 5" in `Created / changed:` gives 4 and 5; FORMAT 4 under `## Status` or in a Flow line claims
    nothing; a FORMAT 2 mention in a config `version` 3 project claims nothing;
  - this spec itself (`docs/specs/spec-aware-planner.md`, read as #326's spec) gives no FORMAT claim and no depends;
  - A claims 4, B claims 4 and 5 → a FORMAT 4 clash; two stories naming only `README.md` → no clash;
  - #300 vs #313: both claim FORMAT 4 → "#300 (Work router) and #313 (Self-maintaining stories) both claim config
    FORMAT 4"; #300 depends on #313 → #313 is placed before #300 even when #300 ranks higher;
  - #227 vs #313: both name `skills/orchestrate/SKILL.md` and `rules/` → one line with both files; a directory covers
    a file in it;
  - a shared spec naming #22 and #74 gives no clash between them; depends exclude its own ids;
  - #317: a Waiting merge story with a `merged` fact for its `link.pr` is off the path, off Parked, under
    `Merged, not moved`; with an `agent-started` fact or a stage move after it, it is on the path; a story waiting
    only on a merged story counts no wait and is not parked for it; an in-progress story ranked 8th is on the path
    with its open wait placed before it, and the 6 other stories stay;
  - a Depends on cycle with an `after` link is reported once, by the existing cycle line;
  - no sources (git failed) → the plan as today plus "Specs not read: …";
  - `specs.js` with a fake git runner: `git grep` exit 1 → no specs, no "Specs not read"; a `docs/specs/old/x.md`
    hit is dropped; a first timeout → no further call, "Specs not read: git timed out after 10 s"; a story without
    `link.branch` gets `docs/a-300-work-router` from the `for-each-ref` output, the local one before `origin/`.
Journeys (`test/journeys/planner.test.js`, `test/journeys/sweep.test.js`): a temp git repo whose path has spaces and
  non-ASCII letters (e.g. `trk plán ü`), base branch `main`, config `version` 3, with:
  - branch `feature/a-313-part2-types`: `docs/specs/self-maintaining-stories-parts.md` (heading names #313,
    a `## Migration` section with `to: 4` and config FORMAT 4, Touches `rules/stories.md`,
    `skills/orchestrate/SKILL.md`);
  - local branch `docs/a-300-work-router` only, story #300 with `link: {}`: `docs/specs/work-router.md` (heading
    #300, a line starting "Depends on #313 parts 2 and 3", "Created / changed: config FORMAT 4", Touches
    `README.md`);
  - story #227 with a saved card whose Files name `rules/stories.md` and `README.md`, and no branch (its spec on
    `main`);
  - story #223 at Waiting merge with a `merged` fact for its PR; a Building story behind 6 Todo stories;
  - a story whose `link.branch` names a branch that does not exist, its spec on `main`.
  `trickster story plan --path` prints #313 before #300 (its branch found by name), both Clashes lines (FORMAT 4;
  `rules/stories.md`, no `README.md` line), #223
  under `Merged, not moved`, the Building story on the path, and the missing-branch story's spec read from `main`.
  The list file and `git status --porcelain`, `git for-each-ref` are unchanged after the run. `story sweep` prints the
  same Path text; `story sweep --json` has `clashes` and `merged`.
  Card save (`test/journeys/story.test.js`): saving a card for #227 whose Files name `rules/stories.md` prints
  "Warning: #313 (Self-maintaining stories) on feature/a-313-part2-types also changes rules/stories.md" on stderr,
  exits 0, and the card is saved.
  Outside a git repository: `plan --path` prints the plan and "Specs not read: …", exit 0.
Skills (`test/planner-skills.test.js`): `plan.md` names Depends on, Merged, not moved and Clashes; `list.md`'s Path
  question carries the Clashes.
The real run: through Claude Code in this repository: `story plan --path` places #313 before #300 (its branch
  `docs/a-300-work-router` found by name) and prints the #227 / #313 file line; a card save on an overlapping story
  shows the warning. #300 now claims FORMAT 5 (`work-router.md`), so no FORMAT clash shows on today's board: the
  journey fixture proves that line.

## Status

Spec 28-11, owner Q&A 1 round (the decision on #326 of 28-11), review round 1 applied (owner: `planner.sharedFiles`).
Tests first: 4931a7b. Built 28-11: `scripts/story/specs.js`, `scripts/lib/config-planner.js`, the planner, sweep and card-save
changes; `story sweep`'s CLI lives in `scripts/story/sweep-apply.js`. Real run 28-11 in this repository: #313 placed before
#300; Clashes on `scripts/lib/config.js`; Merged, not moved #19, #24, #64; a temp-clone card save gave 7 warnings, none for
`README.md`.
