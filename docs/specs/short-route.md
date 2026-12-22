<!-- template: spec v4 -->
# The short route for small text changes (#973)

Feature: a small text change ships with one reader and no waiting, and a script decides that from the diff. Joins #1163 (rule, skill and prompt texts) and #933 (words on a screen).
Targets: none (no screen changes).
Not included: lane balance (old part D, still unbuilt, needs its own story); style-only changes; small code changes (the tiny route has them); a new command; a lighter reader model; the holds on other stories.

## Goal

- One rule reads the diff and names the path: `short`, `normal` or `risky`.
- Ship and merge ask it again, so a change that grew falls back by itself.
- It replaces values 5 and 6 (part C) of `docs/specs/faster-changes.md`. Parts A and B of that spec are in main.

## What the data says

The last 25 merged PRs (#566 to #594), first commit to merge:

| Group | PRs | Lines | Minutes, median (all) | Reviews on the story log |
|---|---|---|---|---|
| Text only | 5 | 5 to 122 | 11 (5, 8, 11, 24, 76) | 1, not shown, 1, 6, 3 |
| Code, up to 200 lines | 7 | 13 to 189 | 18 (11, 11, 16, 18, 19, 36, 484) | 1 or 2; one not shown |
| The rest | 13 | 14 to 1,119 | 135 | not counted |

Where PR 594 (17 lines) spent 171 minutes, from the first try to the merge:

| Minutes | Why | Source |
|---|---|---|
| 94 | the builder start was held: 8 of 8 stories in flight | saved cause 22:59 UTC |
| 65 | ship refused: the playbook is declared by #830; a trial merge with #830 is clean | saved cause 00:34 UTC |
| 12 | writing, 3 reviews, CI, merge | commits, CI runs |

- The gain is the holds: about 159 minutes on that PR, a few minutes on the others.
- Text-only PRs are rare: 7 of the last 100 merges (one week). Style-only: 0 of 100.
- By the rule below, 5 of those 7 are short. PR 576 and PR 590 changed lines about reviews and gates, so they are normal.

## What main already does

| Already there | Where |
|---|---|
| Risky paths are read from the diff, not from the card | `scripts/lib/profile.js:86`, `scripts/story/route.js:40` |
| Tiny route: docs, or at most 20 lines: no test-writer, no critic | `scripts/story/route.js:46-61`, `scripts/story/spec-ready.js:70` |
| Documents under `docs/` and test files need no "Tests first" commit, proved at merge | `scripts/checks/feature-tests.js:67-71` |
| A `docs` or `chore` story needs no spec, card or builder (direct path) | `skills/orchestrate/notice.md:13-19`, text only |

| Missing | Where |
|---|---|
| Tiny is decided from the card's own words; nothing reads the diff again | `scripts/story/route.js:46`; the count is a reviewer's hand step (`agents/card-reviewer.md:28`) |
| A `docs` story that grew code never meets the tests-first gate: it reads the kind only | `scripts/checks/feature-tests.js:78` |
| A text change waits for every story that declares the file | `scripts/story/overlap.js:96`, `scripts/ship/ship.js:109` |
| A story with no card verdict yet merges without one by a plain `merge <pr>` | `scripts/ship/review-refusal.js:26` |
| A gate's words can change in a rule with no security reader | rules, skills and agents are on no risky list |
| One changed word on a screen needs a target picture | `scripts/story/cards.js` `targetComparison`, `scripts/story/ready-check.js:50-53` |

## Use cases

- The owner asks for a playbook line and it is on main in minutes → Spec value 1
- A text change meets a big story on the same file → Spec value 4
- A text change grows a code file after its review → Spec value 3
- An agent calls a code change `docs` → Spec value 3
- A rule edit loosens a gate's words → Spec value 5
- A text PR goes to merge without a reader → Spec value 6
- The owner changes one label on a page → Spec value 7
- A clone wants no short path → Spec value 2
- A project ships a colour change → Not included

## User journeys

First and daily:
- 1. a `docs` story, one rule line changed, committed 2. ship prints `path: short` and opens the PR 3. one card review, CI green 4. merge → test: short-path
- 1. the owner confirms the new words 2. the brief opens without a picture 3. ship proves only those words changed → test: words-only
Failure and recovery:
- 1. a short PR gets a commit with code 2. ship and merge print `path: normal` and the file 3. tests-first is asked → test: short-path
- 1. a trial merge with the other story conflicts 2. ship refuses as today → test: short-path
Another person or machine:
- 1. a clone with its own lower limit 2. its ship uses the lower one, CI the committed one → test: short-path
Leaving and off:
- 1. `shortLines` 0 2. ship holds text as today → test: short-path

## Spec values

1. **One rule.** `pathOf` (new, `scripts/checks/short-path.js`) reads the branch's own commits, the whole diff and the base's config, never the story's kind, route or card. First match wins: `risky` (today's list), `normal` (any row of the table), else `short`. An unread diff or base is `normal`.

   | Not small | How the script sees it |
   |---|---|
   | code that runs, a hook, a process start, a config | any file that is not `*.md` or a document or picture under `docs/`, in any commit |
   | a safety gate, a protected file | the risky list, `runtime.protected` |
   | a link, submodule or executable file | git mode other than 100644 |
   | a steering text deleted or renamed | git status, no rename detection |
   | a gate's words in a steering text | a removed or added line with one of value 5's words |
   | a text that runs or grants | a changed frontmatter block; a line with `` !` `` or starting with `@` |
   | the PR template | `prGate.prTemplate`: the merge reads it |
   | too long to read in one go | over `shortLines` added plus removed lines |

   Steering text: `CLAUDE.md`, `AGENTS.md`, `.claude/`, `agents/`, `skills/`, `rules/` (the list in `scripts/lanes/plan.js`), both playbooks, and the file of every `override` extension; any letter case.
2. **The limit is a knob.** `shortLines` in each work profile: 150 in all four; 0 turns the short path off. CI reads the committed default profile; a clone uses the lower of the committed value and its own.
3. **Decided three times.** `check --light`, `ship` and `merge` each work it out and print `path: short (12 lines of text)` or `path: normal: scripts/x.js runs`; merge uses the PR's fetched head. Nothing stored is trusted; the ship run row keeps the path for the retro. A `docs` story whose diff has a code file is asked for tests first, like a fix, when `prGate.testsFirst` holds `fix`.
4. **No hold on a short change.** The main conversation writes it on a `docs` story, so no builder start waits for the in-flight cap. At ship, a file another story declares is a warning, not a refusal, when a trial merge of the two branches is clean. A conflict or an unreadable branch refuses as today.
5. **Gate words get a second reader.** Words: no-verify, force, hooksPath, protected, secret, pinned copy, gate, tests first, approve, review, verdict, required check. Such a change in a steering text is `normal`, and merge also asks for the security-reviewer's APPROVED.
6. **A reader always.** Merge asks for the card-reviewer's APPROVED at the PR head (or carried, or the owner's accept) for every linked story, also with no verdict yet. Only the config's own `review: "none"` drops it, as its name says.
7. **Words on a screen.** A spec may carry, in place of `Targets:`, the line `Words: "<old>" → "<new>"; … (owner confirmed)`. The brief and the ready check take it. Ship and merge prove it: in every changed screen file each removed line, with those words replaced in any of its places, equals the added line. Else: `not only words: <file>:<line>; a layout, colour or new part needs a target picture`. A screen file is code: tests first, CI and the review stay; the changed assertion is the failing test.

## What stays, what goes

| Stays on every path | Goes on the short path | Why that is safe |
|---|---|---|
| own branch, PR, never on `main` | spec, critic, Q&A | no behaviour changes; a gate's words are never short |
| the required check, green at the head | failing test first | no code in any commit, proved at merge |
| one independent reader | job card, builder, test-writer | the diff is the whole job, at most 150 lines |
| secret scan, pinned copy, `--no-verify`, commit hooks | the wait for a story on the same file | only when git merges both cleanly; the other branch takes the text at its next sync |
| the merge gate, config and workflow rules of `--auto` | a hand choice of route | the script decides |

## Decisions

| # | Question | Recommendation |
|---|---|---|
| 1 | Styles on the short path (owner said yes 16-12)? | Leave out: 0 of 100 merges; it needs a tests-first exemption and a picture proof. The old `looks`, `small`, `ask`, `off` become one number. |
| 2 | Stricter merges: values 5 and 6? | Yes: about 3 minutes on 2 of 7 text PRs; without them the lighter path is the weaker one. |
| 3 | Short path at night too (16-12 said `off`)? | Yes: PR 594 was a night change; CI and the reader stay. |

## Parts

| Part | One concern | Build items |
|---|---|---|
| E | One rule from the diff, at check, ship and merge | 4 |
| F | Words on a screen, and the texts | 3 |

- E1 `pathOf` and the knob (1, 2). E2 the printed line, the run row, the `docs` story with code (3). E3 the clean trial merge (4). E4 the readers at merge (5, 6).
- F1 the `Words:` line in brief and ready check (7). F2 its proof at ship and merge (7). F3 texts and change note.

## Touches

**Files and callers**:
- E: `scripts/checks/short-path.js` (new), `scripts/checks/feature-tests.js`, `scripts/lanes/plan.js`, `scripts/lanes/end-check.js`, `scripts/lib/config-work.js`, `scripts/story/overlap.js`, `scripts/ship/profile-gate.js`, `scripts/ship/ship.js`, `scripts/ship/merge.js`, `scripts/ship/review-refusal.js`
- F: `scripts/lib/ui-targets.js`, `scripts/story/cards.js`, `scripts/story/ready-check.js`, `skills/orchestrate/notice.md`, `skills/orchestrate/job-card.md`, `rules/feature-spec.md`, `agents/builder.md`, `agents/test-writer.md`, `agents/card-reviewer.md`, `docs/checks.md`, `docs/changes/973-short-route.md` (new)

**Old tests**: `test/unit/work-profiles.test.js`, `test/ship/ship-undeclared-touches.test.js`, `test/ship/review-once.test.js`, `test/ship/risky-approval.test.js`, `test/story/phase4-tests-first.test.js`, `test/story/phase4-tiny-route.test.js`, `test/docs/orchestrate-skill.test.js`, `test/docs/screen-targets-docs.test.js`
**Lanes**: ship, merge, story, unit, docs, workflow-gaps, lib
**Build items**: 7
**In flight**, all land first; each part is checked against main again before its tests:

| Story | Shared files | What to watch |
|---|---|---|
| #1172 gaps run | `scripts/story/cards.js`, `agents/builder.md`, `agents/card-reviewer.md`, `skills/orchestrate/notice.md`, `skills/orchestrate/job-card.md` | its `Targets: none` rule sits beside `Words:` |
| #895 job cards | `scripts/story/cards.js`, `scripts/story/ready-check.js`, `rules/feature-spec.md`, `skills/orchestrate/notice.md`, `skills/orchestrate/job-card.md`, `agents/builder.md`, `agents/test-writer.md`, `agents/card-reviewer.md` | `targetComparison` then reads the `Spec` row; `pathOf` never reads a card |
| #1174 structured files | every text of part F | F3 is written on its new form |
| #825 fast hooks | none | |

**Reuse:** `riskyHit`, `branchCommits` (file modes, per-commit files), `isDocsFile`, the steering list, `git merge-tree` as in the merge gate, the knob reader `profileOf`.

## Alternatives and non-goals

| Option | Why not |
|---|---|
| Let rule texts of a fix or feature skip tests first | loosens a gate for nothing: a text change is a `docs` story |
| A command of its own (#1163) | `story add` and `ship` already do it |
| A parser that proves "text only" in any code file | heavy and easy to fool; the owner's words prove it line by line |

## Design probe

Uncovered: a playbook in another language, whose gate words the script does not know → Not included; the card reader still reads it
General form: one function from diff to path, read by check, ship and merge; dangerous paths stay one list
Wins: the holds of PR 594 are gone; two gaps at merge close (values 3 and 6)
Cost: one trial merge per clashing story at ship; a security review on text that names a gate
Changeability: a new reason for "not small" is one row in `pathOf`; the limit is one number per profile

## Threat model

A sloppy agent, never a forger.

| Threat | Answer |
|---|---|
| Code called `docs` | the diff decides; tests first is asked (3) |
| Code added after the review, or added and removed | the path is worked out again at the PR head, over every commit |
| A rule edit that says "skip the review" | gate words: security reader (5) |
| Tool rights widened in an agent's frontmatter | not small (1) |
| The branch raises its own limit | a config change is never text; merge reads the base's config |
| A clone raises its limit | the lower value counts (2) |
| `Words:` hides a layout change | the line-by-line proof (7) |
| `"true"` → `"false"` as words | the owner sees the pair; tests first, CI and the reader stay |

## Rollout

- No migration: `shortLines` is optional. An older pin refuses a config that names it; the default needs no config line.
- After the update a linked story without a card review no longer merges by hand; the refusal names the reviewer to run.
- Undo: `shortLines` 0 for values 1 and 4, the previous version for the rest.

## Contract

| Item | Change |
|---|---|
| `work.profiles.<name>.shortLines` | new, whole number, 0 or more |
| `path: …` line of check, ship, merge | new |
| `Words:` line of a spec | new; `Targets:` unchanged |
| "Undeclared change" at ship | a warning on a clean short change; else unchanged |
| Merge without a card verdict, or with changed gate words | refused, names the reviewer |
| `prGate.testsFirst` | same key; a `docs` story with code counts as `fix` |
| `shortRoute`, `ui.styleFiles` | planned 16-12, never built, dropped |

## Test plan

Journey short-path (`test/ship/short-path.test.js`):
  1. A `docs` story with one rule line ships → `path: short`, the PR opens, merge passes with one APPROVED and green CI
  2. Refused: the same story after a code commit, also when a later commit removes the code → `path: normal`, tests first asked
  3. Another story declares the file: clean trial merge → a warning; a conflict or a missing branch → refused as today
  4. Refused: merge without a card verdict; a changed gate line without the security verdict
  5. `shortLines` 0, and a clone value above the committed one → the lower value counts
Journey words-only (`test/story/words-only.test.js`):
  1. Confirmed words → the brief opens without a picture; ship and merge pass
  2. Refused: an unconfirmed line; a changed class name beside the words → file and line named
Rules (unit tests, `test/unit/short-path.test.js`): each row of value 1's table alone; the 7 text PRs of the last 100 merges, 5 short and 2 normal; CRLF; a word that stands twice on a line
Test files: `test/ship/short-path.test.js`, `test/story/words-only.test.js`, `test/unit/short-path.test.js`

## Critique

## Status

Draft 22-12. Next: the critic, then the Q&A with the three decisions. Built after #1172, #895 and #1174.
