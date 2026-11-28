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
       digit). Read from the story's branch (`item.link.branch`) when it has one, else from the base branch
       (`config.branches.base`), through git with argument arrays (see Git reads);
     - its saved job card (`readCard`), when there is one.
  2. From each source it reads:
     - files: the backticked paths (`pathsIn`, `scripts/story/cards.js`) under the sections Files, Build and Spec
       values, and in a spec also its `Touches:` line (the spec template's name for its files). A section is a
       `## <name>` heading block or a `<Name>:` label block (the label line and its indented lines);
     - depends: every `#N` on a line that starts with `Depends on` (after an optional `- ` or `**`; an `After:`
       line does not count), with or without a colon; part words ("parts 2 and 3") are ignored, the story id
       counts;
     - FORMAT claims: every `FORMAT <n>` and `to: <n>` (with or without backticks around `to: <n>`).
  3. Ranking: a depends id that names another open story ranks the story after it, exactly as an `after` link does
     (`rankPath`'s depth-first placing and its cycle report). A depends id that is Done, Inbox, on hold, missing or
     the story itself is ignored. A depends that only repeats an `after` link counts once.
  4. Merged and in progress (#317):
     - merged: the story has a `merged` fact for its current `link.pr` and no `agent-started` or `pr` fact after it
       (a next part started). It is never on the path and never parked: it shows under `Merged, not moved` with
       "#id (short name): PR #<n> merged: move it (story set <id> --stage done)";
     - in progress: a story in Spec to Waiting merge (`IN_PROGRESS` of `planner.js`) that is not merged is always on
       the path. The path's cap of 6 counts only the other stories: in-progress stories are placed in rank order and
       never cut.
  5. Clashes: among path stories only, two stories clash when one's file covers the other's (`covers`, both ways)
     or both claim the same FORMAT (see Spec values for which claims count). One line per pair, after Postponed:
     "Clashes" then "  #a (short name) and #b (short name) both change <file>[, <file>, <file> and N more]" and
     "  #a (short name) and #b (short name) both claim config FORMAT <n>". The lower id is `#a`. A pair that already
     has an order (an `after` or depends link either way) still prints: it says the later one must rebase on the
     earlier.
  6. It never writes: no list, fact, card, branch, worktree or git ref changes; git runs read-only commands only.
  7. `story card save <id> <card.md>`: after the gates pass and the card is saved, its Files (`pathsIn` of the
     Files section) are compared with every other open story that has a `link.branch`: its saved card's files and
     its spec files read from its branch. Each overlap prints one warning line on stderr, "Warning: #<id> (short
     name) on <branch> also changes <file>", and the save still exits 0. Never a refusal.
Shows in:
  - `story plan --path` and `story sweep` (Path section): `Merged, not moved` and `Clashes` sections, each only when
    it has lines; a `Specs not read: <reason>` line when git could not be run at all;
  - `story sweep --json`: the Path part gains `clashes: [{ a, b, files, format }]` and `merged: [ids]`;
  - chat: `skills/orchestrate/plan.md` shows the Clashes lines under the plan and asks the user to settle each one
    out loud in the Path question (order them with `story set <id> --after <other>`, or accept the rebase);
  - `story card save`: the warning lines.

## Git reads

- Per run, per distinct ref: one `git grep -n -E "^# " <ref> -- docs/specs/*.md` lists every spec's headings; the
  first match of each file is its first heading. Then one `git show <ref>:<path>` per spec file that names a story.
  In practice one `git show` per story per run.
- A run-local cache (`Map` by ref and path) so a spec named by two stories, or read again for card save, costs one
  call. Nothing is cached across runs; no new state file.
- A branch ref that git does not know: `origin/<branch>`, then the base branch. A base branch git does not know:
  the cards only, and the line "Specs not read: base branch <base> not found".
- No git, or not a repository: the cards only, "Specs not read: <git's first error line>". Never a throw.
- Each git call has a 10 s timeout and runs in the project root (`fs.realpathSync.native`), `-c core.quotepath=off`
  so non-ASCII spec paths come back as they are.

## Decided by the spec writer

- The git read's cost and cache: as Git reads above (one `git grep` per ref, one `git show` per spec, a run-local
  cache, no cache across runs); a missing branch falls back to `origin/<branch>`, then the base branch.
- A spec that names many stories (its first heading names several ids, as "#22, #74"): it counts for each of them;
  its depends exclude those ids; two stories never clash on a file or FORMAT that only that shared spec names (one
  spec, one plan). Other `#ids` in the body (history, examples) are ignored: only the first heading and `Depends on`.
- A story with several specs (#313: `self-maintaining-stories.md` and `-parts.md`): all of them count.
- "the base branch" is `config.branches.base`, not a literal `main` (project-neutral).
- The spec's `Touches:` line counts as its Files: specs name their files there, not under a Files heading.
- FORMAT claims count only above the project's config `version` (the format it is on): "migrates FORMAT 2 to
  FORMAT 3" in a FORMAT 3 project claims nothing; a story's claim is the highest such n it names.
- Merged means a `merged` fact for the story's current `link.pr` with no later start (facts only, no `gh` call, so
  the command stays offline); a merged part of a story with a next part started stays on the path.
- "In progress" is the whole Spec to Waiting merge range of `planner.md` rule 3, not only Building; such stories are
  outside the cap of 6.
- Only `Depends on` lines count, not the older `After:` lines of some specs (they mix merged and open work).
- One clash line per pair, at most 3 files then "and N more"; a pair with an order still prints.
- The card-save warning compares the card's Files only (not Build), against open stories with a branch only.
- The warning code lives outside `scripts/story/cards.js` (258 lines): the reads in a new `scripts/story/specs.js`.

## What is new code, what is a rule change

New code:
  - `scripts/story/specs.js` (new): `specSources(store, items)` → `Map(id → { files, depends, formats, specs,
    shared })` with the git reads and the cache; `parseSource(text)` pure (files, depends, formats);
    `overlapWarnings(store, id, files)` for card save.
  - `scripts/story/planner.js`: `rankPath` takes `ctx.specs` (depends as waits; in progress past the cap; merged
    out); new pure `clashesOf(path, specs, version)` and `mergedOf(list, facts, clone)`; `planText` prints
    `Merged, not moved` and `Clashes`.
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
  `scripts/story/sweep.js`, `scripts/story/cli-cards.js`, `skills/orchestrate/plan.md`, `skills/orchestrate/list.md`,
  `docs/specs/planner.md` (a line pointing here), `README.md`, `docs/specs/trickster.md` Status.
Reuse: `pathsIn` and `covers` (`cards.js`), `readCard`, `rankPath`'s placing and cycle report, `isOpen`,
  `shortName`, `localIdOf` (`sync.js`), the facts reader, `config.branches.base` and `version`, the git runner the
  story scripts already use (argument arrays); skill `reuse-first` before `specs.js`.
Not included: writing `after` links from Depends on; refusing a card save; clashes off the path; reading `gh` for
  merged state; a cache file; parsing code imports.
Open questions: none.

## Spec values

- Spec files: `docs/specs/*.md` (top folder only); first `# ` heading; id match `#<id>(?!\d)`.
- Sections read: Files, Build, Spec values, and a spec's `Touches:` line.
- Depends on: lines matching `^\s*(?:[-*]\s+)?(?:\*\*)?Depends on\b`; ids `#(\d+)` on that line.
- FORMAT claims: `\bFORMAT (\d+)\b` and `\bto: (\d+)\b`; counted only when n > config `version`; the highest per
  story.
- Path cap: 6 stories that are not in progress; in-progress stories always added.
- Git: one `git grep` per ref, one `git show` per spec file; 10 s timeout each; ref order branch, `origin/<branch>`,
  base.
- Clash line: one per pair, at most 3 files then "and N more"; the lower id first.
- Card save: warnings on stderr, exit 0.

## Test plan

Rules (unit, `test/planner.test.js` and a new `test/specs.test.js`, pure, fake list, facts and sources):
  - `parseSource`: files from Files, Build, Spec values and Touches; "Depends on: #313 parts 2 and 3" gives [313];
    "Depends on #63 (the heavy-job slot)" gives [63]; `#3130` is not `#313`; FORMAT 4 and `to: 4` give 4; a
    FORMAT 2 mention in a config `version` 3 project claims nothing;
  - #300 vs #313: both claim FORMAT 4 → "#300 (Work router) and #313 (Self-maintaining stories) both claim config
    FORMAT 4"; #300 depends on #313 → #313 is placed before #300 even when #300 ranks higher;
  - #227 vs #313: both name `skills/orchestrate/SKILL.md` and `rules/` → one line with both files; a directory covers
    a file in it;
  - a shared spec naming #22 and #74 gives no clash between them; depends exclude its own ids;
  - #317: a Waiting merge story with a `merged` fact for its `link.pr` is off the path, off Parked, under
    `Merged, not moved`; with an `agent-started` fact after it, it is on the path; an in-progress story ranked 8th is
    on the path, and the 6 other stories stay;
  - a Depends on cycle with an `after` link is reported once, by the existing cycle line;
  - no sources (git failed) → the plan as today plus "Specs not read: …".
Journeys (`test/journeys/planner.test.js`, `test/journeys/sweep.test.js`): a temp git repo whose path has spaces and
  non-ASCII letters (e.g. `trk plán ü`), base branch `main`, config `version` 3, with:
  - branch `feature/a-313-part2-types`: `docs/specs/self-maintaining-stories-parts.md` (heading names #313,
    `to: 4`, config FORMAT 4, Touches `rules/stories.md`, `skills/orchestrate/SKILL.md`);
  - branch `feature/a-300-work-router`: `docs/specs/work-router.md` (heading #300, "Depends on #313 parts 2 and 3",
    config FORMAT 4);
  - story #227 with a saved card whose Files name `rules/stories.md`, and no branch (its spec on `main`);
  - story #223 at Waiting merge with a `merged` fact for its PR; a Building story behind 6 Todo stories;
  - a story whose `link.branch` names a branch that does not exist, its spec on `main`.
  `trickster story plan --path` prints #313 before #300, both Clashes lines (FORMAT 4; `rules/stories.md`), #223
  under `Merged, not moved`, the Building story on the path, and the missing-branch story's spec read from `main`.
  The list file and `git status --porcelain`, `git for-each-ref` are unchanged after the run. `story sweep` prints the
  same Path text; `story sweep --json` has `clashes` and `merged`.
  Card save (`test/journeys/story.test.js`): saving a card for #227 whose Files name `rules/stories.md` prints
  "Warning: #313 (Self-maintaining stories) on feature/a-313-part2-types also changes rules/stories.md" on stderr,
  exits 0, and the card is saved.
  Outside a git repository: `plan --path` prints the plan and "Specs not read: …", exit 0.
Skills (`test/planner-skills.test.js`): `plan.md` names Depends on, Merged, not moved and Clashes; `list.md`'s Path
  question carries the Clashes.
The real run: through Claude Code in this repository: `story plan --path` shows tonight's three clashes against the
  real #300, #313 and #227 branches, and a card save on an overlapping story shows the warning.

## Status

Spec 28-11, owner Q&A 1 round (the decision on #326 of 28-11). Not built.
