<!-- template: spec v4 -->
# Specs stay true on the way (#1306)

Feature: one page per area holds what is true now; agents are sent to it and keep it true
Goal: what a user or agent reads about an area is what the area does today.
Concepts: problem spec drift; design living documentation, single source of truth; implementation just-in-time refinement; code living page (`module-note`, `Covers:` line), cheap merge gate
What it is: a page about the Board, written from today's code, that job briefs name and that a change to the Board has to keep true.
Why: the Board's behaviour is spread over many finished specs, and some lines in them are no longer true.
How it works for you: you read one page once and say what is wrong; after that each Board change brings its new line in the same pull request.
What changes: the Board gets the first page, builder and reviewer briefs name it, a check asks when it was left out, and specs stay where they are.

Who: the owner and teammates (read one page); builders and reviewers (get its name in their brief); every story and fix (writes its line).
Flow:
  1. One docs job writes the Board page from the code → the owner reads it; it merges only then.
  2. A job on Board files gets its brief → `Area page: docs/features/board.md`.
  3. Board code changes and the page does not → the builder's end check names the page and both ways out, before any review.
  4. The builder writes the line, or commits `Area: none, <reason>` → check and ship pass.
Who can do what: write the page's lines: whoever builds the branch. Say what is wrong on the first page: the owner. Skip the question: the `Area: none` commit line.
Created / changed: `docs/features/board.md`; lines on it in later pull requests. No spec is moved or removed.
Ends / cleanup: the knob off: nothing is asked; the page stays as a plain doc.
Settings: the existing `work.profiles.<name>.docs.fold` (`scripts/lib/config-work.js`): `on` refuses (default), `ask` only prints, `off` says nothing.
Notifications: the owner gets the first page to read; the refusal goes to the agent.
Reuse: `scripts/docs/pages.js` (`pagesOf`, `coveringPages`, built for #906, no gate or brief calls them); template `module-note` (`scripts/audit/doc-templates.js`); `scripts/checks/cheap-gates.js` `cheapGates`; `scripts/story/cli-cards.js` `card brief` and `card review`; knob `docs.fold`; the 15 KB doc limit (`scripts/checks/doc-growth.js`); the stale check (`scripts/story/stale-specs.js`, #894). New: `scripts/checks/area-pages.js`.
Not included: the table below; sorting today's specs (story #1303); a check that reads whether a line matches the code; pages for other areas.
Open questions: three, below the spec values.

## Measured (26-12, this repository)

| Question | Result | What it says |
|---|---|---|
| Spec files | 373 in `docs/specs/` (17 are `-data` files), 4.2 MB | 27 % of the bytes are `## Spec values` |
| Read again more than 1 day after merge | 234 of 363 specs, 3,984 reads | mostly by agents (builder 1,174; main 511) |
| Read again more than 7 days after merge | 146 of 221 specs, 1,630 reads | use goes on |
| Older spec changed by hand later | `## Spec values` lines rewritten or removed in 55 of 358; 61 specs have a replaces or supersedes line | people already carry changes over, sometimes |
| Named code or rule files that are gone | 87 of 637 | some text is stale; some files may never have been built |
| Hand sample, one spec (`new-dashboard.md`, 15 values) | 2 stale: value 13 (`/new` beside the old pages), value 10 (reduce motion; now a switch) | one spec is no rate |
| Last 20 story merges | 15 touched a rule or an older spec; 14 a rule, skill, agent or rules doc | rules are already updated by hand |
| Board area | 9 of the last 100 merges changed `scripts/dashboard/*.js` without `dashboard-src/board/` | the page must cover the server files too |
| `docs/features/` today | 4 notes, none with a `Covers:` line | no living page exists yet |

Limits: reads are counts from the session records since 25-11; a later reopen of the same story counts too. Whether a stale line misled anyone was not measured.

Not worth building: code for the just-in-time check (it exists for agreed specs), split code (the 15 KB limit already asks).

## Use cases

- The owner wants to read what the Board does without opening many specs → Spec value 1
- An agent about to change the Board wants to know what holds today → Spec value 3
- A story or fix without a spec changes what the page says → Spec value 4
- A typo breaks a page's `Covers:` line → Spec value 5
- A project with no specs folder or no page installs trickster → Spec value 6
- A spec agreed days ago is about to start → Spec value 7
- The owner wants finished specs out of the folder → Spec value 9
- The owner wants today's old specs sorted out → follow-up #1303

## User journeys

First and daily:
- 1. the page merges after the owner read it 2. a Board job's brief names it 3. the builder writes the new line 4. ship passes → test: area-pages
Failure and recovery:
- 1. Board code changes, the page does not 2. the end check refuses and names both ways out 3. the line or the reason is committed 4. it passes → test: area-pages
Another person or machine:
- 1. a clone or project without any page checks and ships 2. nothing is asked → test: area-pages
Leaving and off:
- 1. the knob is `off` 2. nothing is asked → test: area-pages

## Parts

| Part | One concern | Build items |
|---|---|---|
| 1 | The Board's page, written from today's code | 1 |
| 2 | Briefs name the page | 1 |
| 3 | The check asks | 1 |
| 4 | The rule line for the check before a start | 1 |

## Spec values

1. The first page is `docs/features/board.md`, template `module-note`, second line `Covers: dashboard-src/board/, scripts/dashboard/*.js`. One docs job writes it from today's code, not from old specs; each value is checked against the code, file and line in the hand-off. What looks unintended is listed for the owner, not written as agreed. The owner reads the page before it merges. Over 15 KB it becomes two pages.
2. The page holds what is true on the base branch. A branch that changes what it says writes the new line in the same pull request. Fixes and hotfixes too.
3. The job card brief and the reviewer brief print `Area page: <file>` for each page that covers the job's files.
4. When a covered file changed, the page did not and no commit says `Area: none, <reason of at least 4 words>`, then the builder's end check, `trickster check` and ship refuse, naming the page and both ways out. The merge inherits it from the required check run.
5. A page with a broken `Covers:` line is named by the same check, never silently ignored. Other notes in `docs/features/` are left alone.
6. No page with a `Covers:` line: nothing is asked.
7. Before a story starts it is read against what merged since: still right, change it, already done, or drop it. Only the next three. The owner hears nothing when all is right, and gets one question with the reason when a decision no longer fits. Each check is one story note, `Start check: still right | changed, <why> | already done | dropped, <why>`. The retro counts the notes once there are ten. No new code: for agreed specs `stale-specs.js` already names the touched ones.
8. In part one every spec stays in the folder.
9. Part two starts only if, after five Board stories, the session records show the page was opened. Then a merged story's spec leaves the folder in a later pull request, and only after the story window reads the last commit that held it. A `Folded specs` line on the page maps each removed spec to that commit.
10. Also part two: a story spec names the lines it adds and drops, matched exactly. A line to drop that is not there at the branch's fork point says "changed since: look again"; a merged part is not judged again. The named lines are part of what the owner agrees; a `CLAUDE.md` line is never agreed unattended.

## Agreed 25-12, not in part one

| Point | Why not now |
|---|---|
| A story spec names its targets; the lines are matched at the merge | needs exact-line rules for two stories and parts (value 10); the page must be read first |
| The story spec leaves the folder | five gates read it from the branch and the story window from the checkout (value 9) |
| Targets other than a page (rules, skills, agents, README, CLAUDE.md) | 14 of 20 merges already change them; `agents/builder.md` already asks for docs a change makes wrong |
| Each rule names its test | a second feature with its own cost; no gate here needs it |
| Behaviour changed without a target: the merge asks, for everything | only folders with a page are asked about |
| Areas come from the code, confirmed once by the user | one area is named by this spec; a list is worth it with the second page |
| A suggested split for a long page | the 15 KB refusal already says to move a part out |

## Open questions

| # | Question | Recommended | Other | Example of the recommended result |
|---|---|---|---|---|
| 1 | You agreed on 25-12 that the story spec leaves the folder at the merge. Build the page and its readers first, and removal only if the page gets used? | Yes: this order. | Everything now: named lines, removal and the finder change in one story, risky route. | Next week a Board job's brief says `Area page: docs/features/board.md`, and `docs/specs/` is unchanged. |
| 2 | Board code changes and the page does not: does the check stop? | Yes, it stops the agent, never you. | Print a note only. | `scripts/dashboard/needs.js changed, docs/features/board.md did not: write the line, or commit "Area: none, only moves code around".` |
| 3 | Is one rule line enough for the check before a start? | Yes, with the retro counting after ten. | A command that does the check and keeps the count. | A story's history shows `Start check: already done` and it is closed without a build. |

## Touches

**Files and callers**: new `scripts/checks/area-pages.js`, called by `cheapGates` in `scripts/checks/cheap-gates.js` (callers: `lanes/check.js`, `lanes/check-github.js`, `lanes/end-check.js`, `lanes/plan-line.js`, `ship/ship.js`; `ship/merge-gate.js` and `ship/ci-merge.js` take only its line lint); `scripts/story/cli-cards.js` `brief` and `review`; `scripts/docs/pages.js` (which broken pages are named); `skills/orchestrate/plan.md`; new `docs/features/board.md`; `docs/specs/docs-structure.md` (mark what this replaces)
**Gone or changed**: changed `docs.fold` meaning (part 3); changed, from #906: the builder writes the page's lines, no docs agent folds after a batch (parts 1 and 3)
**Old tests**:

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/docs/docs-structure.test.js` | keep | fold list and pages | 3 |
| `test/unit/docs-structure.test.js` | keep | `docs.fold` values and page reading stay | 3 |

**Lanes**: docs, story, unit (not tried: which lanes the files select).
**Build items**: 4.
**In flight**: `gh pr list` showed no open PR on 26-12. #1303 (audit topic old specs) comes after. #927 (gates read folded specs): its `Pages:` brief line is value 3 here, the rest belongs to part two.

## Alternatives and non-goals

| Option | Verdict |
|---|---|
| The whole 25-12 design in one story | question 1: a writer and a gate with a removal, before anyone reads a page |
| `docs/specs/docs-structure.md` (#906, agreed 12-12) | its page and template are reused; it stalled with no page and no reader. Its fold list (`scripts/docs/fold.js`) has no caller and stays untouched |
| A page that starts nearly empty | out: agents would still open the old specs and form no habit |
| Change notes in `docs/changes/` as the carrier | out: they say what changed, not what is true |
| Seam to #1303 | #1306 keeps new changes true; #1303 sorts the files that exist and asks before each change |

## Design probe

Uncovered: a wrong line → Not included (the reviewer gets the page); a job without a card gets no brief line → the check still asks
General form: a page names its own code (`Covers:`); no list of areas is kept anywhere else
Wins: agents get one page at once; part two is built only on evidence
Cost: one docs job and one owner read (minutes and tokens not measured); no agent or run added after that
Changeability: a new area is one page with a `Covers:` line
Loop: a covered file opens it; a line or reason closes it; check and ship name it; the retro counts start checks

## Rollout

The knob exists, no format step. A clone on an older pinned version asks nothing; the required check run on GitHub follows the version the project pins. No page on base means silent, so parts 2 and 3 may merge before the page. Undo: the knob `off`.

Threat model: a careless agent, not an attacker: a blanket `Area: none` (the reviewer sees the commit), a broken `Covers:` line (value 5).

## Contract

New: the brief line `Area page:`, the commit line `Area: none, <reason>`, the refusals of values 4 and 5, the note `Start check:`. Changed: `docs.fold` now drives the check. Kept: `docs/specs/`, `spec-ready`, change notes, `runtime.docsMap`.

## Test plan

Journey area-pages (`test/docs/docs-structure.test.js`):
  1. A page and a card on covered files → card brief and card review print `Area page:`
  2. Refused: covered code, page unchanged → check and ship name page and ways out; with the line, or `Area: none, only moves code around`, both pass
  3. Refused: a reason under 4 words; a page with a broken `Covers:` line is named
  4. No page, knob `off` → nothing asked; knob `ask` → printed, passes; a plain note in `docs/features/` → not named
Rules (unit tests): covered paths with Windows separators; a server file matched by `scripts/dashboard/*.js`; a page changed only by another branch does not count.
First real run: the Board page, read by the owner, then the first Board story after it.
Test files: `test/docs/docs-structure.test.js`, `test/unit/docs-structure.test.js`

## Critique

Critic: spec-reviewer 26-12 at 40aa9f2b, 8 findings
- 1: → Spec value 3
- 2: → Spec value 9
- 3: → Spec value 9
- 4: → Spec value 4
- 5: → Spec value 1
- 6: → Spec value 10
- 7: → Spec value 10
- 8: → Spec value 7

## Status
26-12: reworked after the critic, not agreed. Next: the owner's Q&A on the three questions; the values changed, so a last read by a new critic first.
