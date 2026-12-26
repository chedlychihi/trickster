<!-- template: spec v4 -->
# Specs stay true on the way (#1306)

Feature: one page per area holds what is true; a story's spec only says which lines it changes there
Goal: what a user or agent reads about an area is what the area does today.
Concepts: problem spec drift; design living documentation, single source of truth; implementation delta spec (change order), just-in-time refinement; code living page (`module-note`, `Covers:` line), cheap merge gate
What it is: a short table in a story's spec that names the lines it adds to or drops from the lasting pages, and a check that those lines arrived.
Why: the Board's behaviour is spread over many finished specs, and some lines in them are no longer true.
How it works for you: you open one page about the Board and read what it does now; a story that changes it brings the new line in the same pull request.
What changes: a story spec gets `## Lands in`, ship and merge check it, the story's spec file leaves the folder, and the Board gets the first page.

Who: the owner and teammates (read one page); builders and reviewers (read the page instead of old specs); every story and fix (writes its line).
Flow:
  1. A story is agreed with a spec whose `## Lands in` names each line to add or drop → the owner sees the future wording before the build.
  2. The builder changes the code, writes those lines into their targets and removes the story's spec → one pull request holds both.
  3. Ship and merge read the targets → a missing line is named with its file, nothing merges.
  4. A fix without a spec changes code a page covers → it writes its line on the page, or says in a commit why none is needed.
Who can do what: write lines: whoever builds the branch. Say yes to a `CLAUDE.md` line: the owner, by agreeing the spec. Skip the question: a commit line `Area: none, <reason>`.
Created / changed: `docs/features/board.md`; the targets named; the story spec file removed; nothing on the base before the merge.
Ends / cleanup: a story spec ends at its merge; git keeps it. Off: the knob, nothing is asked.
Settings: the existing `work.profiles.<name>.docs.fold` (`scripts/lib/config-work.js`): `on` refuses (default), `ask` only prints, `off` says nothing.
Notifications: none to the owner; the refusal goes to whoever ships.
Reuse: `scripts/docs/pages.js` (`pagesOf`, `coveringPages`, built for #906, no gate calls them); template `module-note` (`scripts/audit/doc-templates.js`); `scripts/checks/cheap-gates.js` `cheapGates`; `scripts/story/specs.js` `specSources`; knob `docs.fold`; the 15 KB doc limit (`scripts/checks/doc-growth.js`); the stale check (`scripts/story/stale-specs.js`, #894). New: `scripts/checks/area-lines.js`.
Not included: sorting today's specs and filling pages from them (story #1303); a test named per rule; a check that reads whether the line matches the code; pages for other areas.
Open questions: four, below the spec values.

## Measured (26-12, this repository)

| Question | Result | What it says |
|---|---|---|
| Spec files | 373 in `docs/specs/` (17 are `-data` files), 4.2 MB | 27 % of the bytes are `## Spec values` |
| Read again more than 1 day after merge | 234 of 363 specs, 3,984 reads | old specs are used, so a wrong line in them can mislead |
| Read again more than 7 days after merge | 146 of 221 specs, 1,630 reads | use goes on |
| Who reads (over 1 day) | builder 1,174; general-purpose 728; main 511; card-reviewer 387; spec-reviewer 291; test-writer 242; other 651 | mostly agents, not people |
| Older spec changed by hand later | `## Spec values` lines rewritten or removed in 55 of 358; 61 specs have a replaces or supersedes line | people already carry changes over, sometimes |
| Named code or rule files that are gone | 87 of 637 | some text is stale; some files may never have been built |
| Hand sample, one spec (`new-dashboard.md`, 15 values) | 2 stale: value 13 (`/new` beside the old pages), value 10 (reduce motion; now a switch) | it was also updated by hand in later PRs; one spec is no rate |
| Last 20 story merges | 15 touched a rule or an older spec; 14 a rule, skill, agent or rules doc; 5 an older spec; 20 brought a new spec; 19 a change note | rules are already updated by hand |

Limits: reads are `Read`, `Grep` and shell reads in the session records since 25-11, counts only; a later reopen of the same story counts too. Whether a read misled anyone was not measured.

| Part of the design | Verdict |
|---|---|
| A page per area, fed at the merge | worth it for the Board: no page holds its behaviour; `docs/rules/dashboard-look-board.md` holds its look only |
| Naming rule, skill and agent targets | cheap, earns little: 14 of 20 merges already change them; how many should have was not measured |
| Asking for every area of the repository | not yet: only a folder with a page is asked about |
| Code for the just-in-time check | not worth it: see value 8 |
| A test named per rule, split suggestion code | not worth it now: the 15 KB limit already asks for a split |

## Use cases

- The owner wants to read what the Board does without opening many specs → Spec value 1
- The owner wants to see the future wording before a build → Spec value 2
- A reader wants the page true the day the change arrives → Spec value 4
- A fix without a spec changes what the page says → Spec value 5
- A project with no specs folder or no page installs trickster → Spec value 6
- A reviewer needs the story spec after it left the folder → Spec value 7
- A spec agreed days ago is about to start → Spec value 8
- Two stories change the same line → Spec value 9
- The owner wants today's old specs sorted out → follow-up #1303

## User journeys

First and daily:
- 1. a spec names a Board line 2. the builder writes it and removes the spec 3. ship passes → test: area-lines
Failure and recovery:
- 1. a named line is missing 2. ship refuses and names file and line 3. the line is written 4. ship passes → test: area-lines
- 1. a fix round starts after the spec left 2. the spec is found in git → test: removed-spec
Another person or machine:
- 1. a clone without any page ships 2. nothing is asked → test: area-lines
Leaving and off:
- 1. the knob is `off` 2. ship asks nothing and specs may stay → test: area-lines

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 | The change order: spec section and rule texts | 1 |
| 2 | The check at ship and merge | 1 |
| 3 | A removed spec is still found | 1 |
| 4 | The first Board page | 1 |

## Spec values

1. An area page is `docs/features/<area>.md`, template `module-note`, second line `Covers: <folders>`. It holds what is true on the base branch. The first is `board.md`, `Covers: dashboard-src/board/`. Area specs do not live in `docs/specs/`, where every gate reads a file as a story's spec.
2. A story spec has `## Lands in`: `| Target | Do | Line |`, Do `add` or `drop`; a change is one of each. A line is the whole line as it stands in the target; its why is an `add` row under `Why it is so`. A target is any text in the repository: page, rule, playbook, agent, skill, README, CLAUDE.md. Nothing to carry: `none: <why>`.
3. The branch that builds writes the lines and removes its story spec, in the same pull request. A story in parts removes it with the last part.
4. Ship and merge refuse when an `add` line is missing, a `drop` line is still there, or a spec with `## Lands in` is still in `docs/specs/` at the last part. `trickster check` prints the same lines and stays green.
5. A branch that changes a file a page covers, leaves the page unchanged and has no `Lands in` row or `none:` for it is asked: write the line, or add a commit line `Area: none, <reason of at least 4 words>`. Fixes and hotfixes too.
6. No `docs/features/` page with a valid `Covers:` line: nothing is asked about code. A spec without `## Lands in` is not judged: today's specs stay as they are.
7. A spec the branch removed is read from the last commit that held it, by the one spec finder. After the merge git and the story keep it.
8. The just-in-time check needs no new code. For agreed specs it exists: after a merge the waiting specs it touches are named, the plan skips them, and `spec-ready --changes` or `--still-right` answers. The new part is one rule line: before a start, a story without an agreed spec is read against the merges since it was written, only the next three; each result is one note, `Start check: still right | changed, <why> | already done | dropped, <why>`.
9. Two stories on one line: git's merge conflict stops the second, which looks again.

## Open questions

| # | Question | Recommended | Other | Example of the recommended result |
|---|---|---|---|---|
| 1 | Does the story spec leave the folder already in part one? | Yes, as agreed 25-12. It costs the finder change (value 7) and the risky route. | Keep the file with a first line `Moved to: <page>`; #1303 removes it later. Three build items, normal route. | The pull request shows `board.md` +2 lines and `docs/specs/board-x.md` deleted. |
| 2 | When the Board's code changes and its page does not, does ship stop? | Yes, it stops the agent, never you. | Print a note only. | `dashboard-src/board/ changed, docs/features/board.md did not: write the line, or commit "Area: none, only moves code around".` |
| 3 | How does the Board page start? | Nearly empty: a few lines of what it is; each story adds its own. | Written in full from the code now, one docs job; this belongs to #1303. | After three stories the page has their lines and a header, nothing from old specs. |
| 4 | Is one rule line enough for the check before a start? | Yes; count after ten stories with a search for `Start check:`. | A command that does the check and keeps the count. | A story's history shows `Start check: already done` and it is closed without a build. |

## Touches

**Files and callers**: new `scripts/checks/area-lines.js`, called by `cheapGates` in `scripts/checks/cheap-gates.js` (callers: `lanes/check.js`, `check-github.js`, `end-check.js`, `plan-line.js`, `ship/ship.js`, `merge-gate.js`, `ci-merge.js`, `base-sync.js`); `scripts/story/specs.js` `specSources` (callers: `spec-ready.js` `findSpecs`, `design-probe.js`, `overlap.js`, `ship/story.js`, `next-start.js`, `gap-place.js`, `list-notes.js`, `cli-status.js`, `steps-plan.js`); `scripts/story/cards.js` `targetComparison` (reads a spec by its path); `rules/feature-spec.md` (over its size limit: replace lines, do not add); `rules/doc-templates.md`; `agents/builder.md`; `agents/spec-reviewer.md`; `skills/orchestrate/plan.md`; new `docs/features/board.md`; `docs/specs/docs-structure.md` (mark what this replaces).
**Gone or changed**: changed `docs.fold` meaning (part 2); changed, from #906: a docs agent folds after a batch and a builder never edits a page (parts 1 and 2)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/docs/docs-structure.test.js` | keep | fold list and pages | 2 |
| `test/unit/docs-structure.test.js` | keep | `docs.fold` values stay | 2 |
| `test/unit/specs.test.js` | keep | the finder's reads stay; a case is added | 3 |

**Lanes**: docs, story, unit (not tried: which lanes the files select).
**Build items**: 4.
**In flight**: `gh pr list` showed no open PR on 26-12. #1303 (audit topic old specs) comes after. #927 (gates read folded specs): its finder part is value 7 here.

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| The design of `docs/specs/docs-structure.md` (#906, agreed 12-12): a docs agent folds after a batch | replaced: the owner's 25-12 notes put the lines in the same pull request. Its pages and template are reused; its fold list (`scripts/docs/fold.js`) has no caller and stays for #1303 to use or delete |
| A script writes the lines at merge | out: nothing commits on the base branch |
| Change notes in `docs/changes/` as the carrier | out: they say what changed, for the changelog, not what is true |
| Seam to #1303 | #1306 keeps new changes true; #1303 sorts the files that exist, asks before each change and may use the same pages |

## Design probe

Uncovered: a wrong line → Not included (reviewer reads it); a `docs/` target changed elsewhere marks no waiting spec stale → follow-up #927; the story window spec link → not tried
General form: a page names its own code (`Covers:`), a spec names its own targets; no list of areas is kept anywhere else
Wins: the Board page starts to be true with the next story; #1303 gets a place to move old values to
Cost: one git read per check; writing the line at spec time; no agent and no run added
Changeability: a new area is one page with a `Covers:` line
Loop: a spec's `## Lands in` or a covered file opens it; the lines arriving closes it; ship and merge name what is open

## Rollout

The knob exists, no format step. A clone on an older pinned version does not check and reads no removed spec: `minVersion` is raised before the first spec is removed. Undo: the knob `off`.

## Contract

New: `## Lands in`, the commit line `Area: none, <reason>`, the refusals of values 4 and 5. Changed: `docs.fold` now drives the check. Kept: `docs/specs/` for open work, `spec-ready`, change notes, `runtime.docsMap`.

## Test plan

Journey area-lines (`test/docs/docs-structure.test.js`):
  1. A spec with one `add` and one `drop` row, both done, spec removed → passes
  2. Refused: a missing `add`, a `drop` still there, the spec still in the folder → each named with its file, nothing merged
  3. Refused: covered code, page untouched, no reason → asked; with `Area: none, only moves code around` → passes
  4. No page; a spec without `## Lands in`; knob `off` → nothing asked; knob `ask` → printed, passes
  5. Race: two branches change one line → the second gets a merge conflict
Journey removed-spec (`test/unit/specs.test.js`):
  1. A branch that removed its spec → the finder, the design probe and a screen card still read it
  2. A spec removed by nobody and never written → still "no spec"
Rules (unit tests): rows with Windows line ends and a `|` inside code; a reason under 4 words refused; a part that is not the last keeps the spec.
First real run: the first Board story after this one.
Test files: `test/docs/docs-structure.test.js`, `test/unit/docs-structure.test.js`, `test/unit/specs.test.js`

## Status
26-12: prepared, not agreed, no critic yet. Next: the critic, then the owner's Q&A on the four questions.
