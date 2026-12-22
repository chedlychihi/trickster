<!-- template: spec v4 -->
# The short route for small text changes (#973)

Feature: a small text change ships with one reader and no waiting, and a script decides that from the diff. Joins #1163 (rule, skill and prompt texts) and #933 (words on a screen).
Targets: none (no screen changes).
Not included: lane balance (old part D, still unbuilt, needs its own story); style-only changes; small code changes (the tiny route has them); a new command.

## Goal

- Done when: a small text change is on main with one reader and no hold, and the same diff with code is refused the short path.
- One rule reads the diff and names the path: `short`, `normal` or `risky`. The direct path for small texts exists (`skills/orchestrate/notice.md:13-19`), but nobody took it on 22-12: `trickster next` now names it where the work starts.
- It replaces values 5 and 6 (part C) of `docs/specs/faster-changes.md`.

## What the data says

From the last 25 merged PRs (#566 to #594), first commit to merge:

| Group | PRs | Lines | Minutes, median (all) | Reviews on the story log |
|---|---|---|---|---|
| Text only | 5 | 5 to 122 | 11 (5, 8, 11, 24, 76) | 1, not shown, 1, 6, 3 |
| Code, up to 200 lines | 7 | 13 to 189 | 18 (11, 11, 16, 18, 19, 36, 484) | 1 or 2; one not shown |

Where PR 594 (17 lines) spent 171 minutes, from the first try to the merge:

| Minutes | Why | Source |
|---|---|---|
| 94 | the builder start was held: 8 of 8 stories in flight | saved cause 22:59 UTC |
| 65 | ship refused: the playbook is declared by #830; a trial merge with #830 is clean | saved cause 00:34 UTC |

- The gain is the holds: about 159 minutes on that PR, a few minutes on the others.
- Text-only PRs are rare: 7 of the last 100 merges (one week). Style-only: 0 of 100.
- The 7 are PRs 538, 554, 573, 576, 580, 590 and 594. All are short by the rule below; 5 of them change a steering text.

## What main misses

| Missing | Where |
|---|---|
| Tiny is decided from the card's words; nothing reads the diff again (risky paths do: `scripts/lib/profile.js:86`) | `scripts/story/route.js:46` |
| A `docs` or `chore` story that grew code skips the tests-first gate | `scripts/checks/feature-tests.js:78` |
| A text change waits for every story that declares the file | `scripts/story/overlap.js:96`, `scripts/ship/ship.js:109` |
| A story with no verdict yet, or a PR with no story, merges without a reader | `scripts/ship/review-refusal.js:14,26` |
| One changed word on a screen needs a target picture | `scripts/story/cards.js`, `scripts/story/ready-check.js:50-53` |

## Use cases

- The owner asks for a playbook line and it is on main in minutes → Spec value 1
- A session does not know the short path is open → Spec value 3
- A text change meets a big story on the same file → Spec value 4
- Two stories write rules that contradict → Spec value 4
- An agent calls a code change `docs`, or adds code after the review → Spec value 6
- A rule edit loosens a gate → Spec value 5
- A text PR goes to merge without a reader or a story → Spec value 5
- The owner changes one label on a page → Spec value 7
- A project ships a colour change → Not included

## User journeys

First and daily:
- 1. `trickster next` says the short path is open 2. one rule line is committed on a `docs` story, no builder 3. ship opens the PR 4. the security-reviewer approves, CI is green, merge → test: short-path
- 1. the owner confirms the new words 2. the brief opens without a picture 3. ship proves only those words changed → test: words-only
Failure and recovery:
- 1. a short PR gets a commit with code 2. ship and merge name the file and ask for tests first → test: short-path
Another person or machine:
- 1. a teammate's text PR has no story 2. merge refuses and names the two commands 3. it merges once linked and read → test: short-path
Leaving and off:
- 1. `shortLines` 0, or the night profile 2. ship holds text as today → test: short-path

## Spec values

1. **One rule.** `pathOf` (new, `scripts/checks/short-path.js`) reads the branch's commits, the whole diff and the base's config, never the story's kind, route or card. First match wins: `risky` (today's list), `normal` (any row below), else `short`. An unread diff or base is `normal`. It returns `{ path, why }`. The Version commit of a dev merge is left out only when `versionParent` (`scripts/ship/merge-gate.js`) proves that it changes nothing but the version number, never by `versionOnly` alone and never by its message. A version file changed only by such commits is also left out of the whole diff, of its line count and of a sync's own files.

   | Not small | How the script sees it |
   |---|---|
   | code that runs, a hook, a process start, a config | any file but `*.md`, or a document or picture under `docs/`, in any own commit |
   | a safety gate, a protected file | the risky list, `runtime.protected` |
   | a link, submodule or executable file | git mode other than 100644 |
   | a steering text renamed or deleted | git status, no rename detection |
   | a text that loads, runs or grants | a line that adds or removes an `@path` or `` !` ``; a changed frontmatter block |
   | the PR template | `prGate.prTemplate`: the merge reads it |
   | too long | over `shortLines` added plus removed lines |

   **Steering text**: `CLAUDE.md`, `AGENTS.md`, `CLAUDE.local.md`, `.claude/**`, `commands/*.md`, a nested `.claude/commands/**`, `agents/**`, `skills/**`, `rules/**`, `docs/rules/**`, both playbooks, `traps.file`, every `override` file, and every file one of these imports with `@path` anywhere in a line, at the base or the head. Any letter case.
2. **The limit is a knob.** `shortLines`: 150 in light, normal and turbo, 0 (off) in night (owner 16-12). Check, ship and merge read the clone's active profile: its value in the base's config, or the clone's own setting when lower. CI never works out the path: it cannot know a clone's mode.
3. **Said where the work starts.** `trickster next <id>` on a `docs` or `chore` story prints `short path open: text only, at most 150 lines; no card, no builder`; once it has commits, the path with its reason (`normal: scripts/x.js runs`) and the reader. No other command prints a path; a refusal names the file.
4. **No hold.** A story whose diff is short does not count in the in-flight caps. At ship a file another story declares is a warning when a trial merge of the two branches is clean; a conflict or an unreadable branch refuses as today. A clean merge does not show contradicting rules, so every ship prints, per text both sides changed, `main changed <file> since your branch began: read the whole file`; that line goes into the reviewer's brief.
5. **One independent reader.** Merge asks one APPROVED at the PR head (or carried, or the owner's accept) on every short change: the security-reviewer's when a steering text changed, else the card-reviewer's. The approval that releases a train or `--auto` follows the same reader: one function (`readersOf`) names it.
   - The risky route always asks both, also for a short steering text.
   - A diff that is not read refuses the merge: `diff not read …: run merge again`.
   - Where the security-reviewer is the only reader, its approval carries only over what the card-reviewer's would (`CHANGELOG.md`, `docs/changes/`), never `test/`, css or pictures.
   - A text-only change of a steering text that is not short asks both.
   - A PR without a linked story that is short, or changes a steering text, is refused: `story add "<title>"`, then `story set <id> --branch <branch>`. The traps flush prints both.
   - `review: "none"` stays as it is: today only printed, no gate reads it.
6. **Code is never called text.** A `docs` or `chore` story whose own commits hold a code file counts as a fix for `prGate.testsFirst`. A base-sync merge counts only with the branch's own changes, as `docsOnly` does.
7. **Words on a screen.** A spec may carry, in place of `Targets:`, the line `Words: "<old>" → "<new>"; … (owner confirmed)`. Old and new are visible text: not empty, at least one letter, none of `< > { } = ;`. Brief and ready check take it.
   - Ship and merge prove it: never a stylesheet; in each changed screen file removed and added lines pair one to one, and each removed line with those words replaced equals its added line.
   - A binary screen file is never only words.
   - A `Words:` line of a spec that is on the base and is not this story's (heading) is unproven: the brief asks a target picture.
   - Else: `not only words: <file>:<line>; a layout, colour or new part needs a target picture`.
   - A screen file is code: tests first, CI and the review stay.
8. **The rule guards itself.** `scripts/checks/short-path.js` and `scripts/ship/review-refusal.js` join the risky list in `scripts/lib/config-router.js`, by name, and the approval gate's own files (`GATE_FILES`).

## What stays, what goes

| Stays on every path | Goes on the short path | Why that is safe |
|---|---|---|
| own branch, PR, never on `main` | spec, critic, Q&A, job card, builder | the diff is the whole job, at most 150 lines |
| the required check, green at the head | failing test first | no code in any commit, proved at merge |
| an independent reader | the second reader | the stricter one stays for a steering text |
| every other gate | the wait on a shared file | only when git merges both cleanly |

## Decisions

| # | Question | Recommendation |
|---|---|---|
| 1 | Styles on the short path (owner said yes 16-12)? | Leave out: 0 of 100 merges; it needs a tests-first exemption and a picture proof. |
| 2 | Stricter merges: the security-reviewer reads every small steering text, and such a PR needs a story? | Yes: about 3 minutes each; else the lighter path is the weaker one. |

## Parts

| Part | One concern | Build items |
|---|---|---|
| E | One rule from the diff, used by next, ship and merge | 4 |
| F | Words on a screen, and the texts | 2 |

- E1 `pathOf`, the knob, the risky list (1, 2, 8). E2 merge: reader, story, code as a fix (5, 6). E3 `next` and the caps (3, 4). E4 trial merge and the "read the whole file" line (4).
- F1 the `Words:` line and its proof (7). F2 texts and change note.

## Touches

**Files and callers**:
- E: `scripts/checks/short-path.js` (new), `scripts/checks/feature-tests.js`, `scripts/lanes/plan.js`, `scripts/lanes/end-check.js`, `scripts/lib/config-work.js`, `scripts/lib/config-router.js`, `scripts/lib/traps.js`, `scripts/story/overlap.js`, `scripts/story/mains.js`, `scripts/story/next.js`, `scripts/story/workflow-map-steps.js` (the knob), `scripts/hooks/review-settle.js`, `scripts/ship/approval-carry.js`, `scripts/ship/ship.js`, `scripts/ship/merge.js`, `scripts/ship/review-refusal.js`, `scripts/checks/tool-facts.js`
- F: `scripts/lib/ui-targets.js`, `scripts/story/cards.js`, `scripts/story/ready-check.js`, `skills/orchestrate/notice.md`, `skills/orchestrate/job-card.md`, `rules/feature-spec.md`, `agents/builder.md`, `agents/test-writer.md`, `agents/card-reviewer.md`, `agents/security-reviewer.md`, `docs/checks.md`, `docs/changes/973-short-route.md` (new)

**Old tests**: `test/unit/work-profiles.test.js`, `test/ship/ship-undeclared-touches.test.js`, `test/ship/review-once.test.js`, `test/ship/risky-approval.test.js`, `test/story/phase4-tests-first.test.js`, `test/story/workflow-map.test.js`, `test/story/derived-caps.test.js`, `test/docs/orchestrate-skill.test.js`, `test/docs/screen-targets-docs.test.js`, `test/unit/phase5c-checks.test.js`, `test/story/review-release.test.js`, `test/merge/gates-read-profile.test.js`, `test/merge/ship-merge.test.js`, `test/helpers/merge-train.js`, `test/helpers/secured.js`, `test/ship/retro-intake-signals.test.js`, `test/helpers/look-ok-chat.js`, `test/helpers/ui-project.js`, `test/unit/phase5c-checks-router.test.js`, `test/ship/cause-records-writers.test.js`, `test/ship/red-evidence-writers.test.js`, `test/merge/gaps-run-22-12-lint.test.js`, `test/helpers/parallel-builds.js`
**Lanes**: ship, merge, story, unit, docs, workflow-gaps, lib
**Build items**: 6
**In flight**, all land first:

| Story | Shared files | What to watch |
|---|---|---|
| #1172 gaps run | cards, next, the texts | its `Targets: none` rule sits beside `Words:` |
| #895 job cards | cards, ready-check, config-router, the texts | `targetComparison` then reads the `Spec` row |
| #1174 structured files | every text of part F | F2 is written on its new form |
| #825 fast hooks | none | |

**Reuse:** `riskyHit`, `branchCommits`, `isDocsFile`, the steering list, `git merge-tree` as in the merge gate, the knob reader `profileOf`.

## Alternatives and non-goals

| Option | Why not |
|---|---|
| A list of gate words that sends a rule to normal | 463 of 580 rule lines with never, must, only or refuse hold none of them; English only |
| Rule texts of a fix or feature skip tests first | loosens a gate for nothing: a text change is a `docs` story |

## Design probe

Uncovered: a steering text changed together with code (43 of the last 100 merges) keeps today's readers → Not included
General form: one function from diff to path, read by next, ship and merge; dangerous paths stay one list
Wins: no more holds like PR 594's; two gaps at merge close (values 5 and 6)
Cost: one trial merge per clashing story at ship; a security review on each small steering text
Changeability: a new reason for "not small" is one row in `pathOf`; the limit is one number per profile

## Threat model

A sloppy agent, never a forger.

| Threat | Answer |
|---|---|
| Code called `docs` or `chore`, or added after the review | the diff decides again at the PR head, over every own commit (1, 6) |
| A rule that says "skip the review", in any language | the security-reviewer reads every steering text (5) |
| `Words:` hides a layout change | the line-by-line proof (7) |
| `"true"` → `"false"` as words | the owner sees the pair; tests first, CI and the reader stay |

## Rollout

- No migration: `shortLines` is optional. An older pin refuses a config that names it; the default needs no config line.
- After the update a small text PR needs a story and one approval; the refusal names both.
- Undo: `shortLines` 0 for values 1 and 4, the previous version for the rest.

## Contract

| Item | Change |
|---|---|
| `work.profiles.<name>.shortLines` | new, whole number, 0 or more |
| `trickster next` | new line on `docs` and `chore` stories |
| `Words:` line of a spec | new; `Targets:` unchanged |
| "Undeclared change" at ship | a warning on a clean short change |
| Merge of a small or steering text | needs a story and its reader |
| `prGate.testsFirst` | same key; `docs` and `chore` with code count as `fix` |

## Test plan

Journey short-path (`test/ship/short-path.test.js`):
  1. `next` names the open path; a `docs` story with one rule line ships and merges with the security-reviewer's APPROVED alone
  2. Refused: after a code commit, also when a later commit removes the code → tests first asked, on `docs` and `chore`
  3. Another story declares the file: clean trial merge → a warning; a conflict or a missing branch → refused
  4. Refused: no approval; a steering text with only the card verdict; a PR without a story
  5. A full in-flight cap: a short story is not counted; `shortLines` 0 and the night profile → counted and held
Journey words-only (`test/story/words-only.test.js`):
  1. Confirmed words → the brief opens without a picture; ship and merge pass
  2. Refused: an unconfirmed line, a stylesheet, an extra line, a changed class name → file and line named
Rules (unit tests, `test/unit/short-path.test.js`): each row of value 1 alone; an import in the middle of a line; a base-sync merge; a real Version commit stays short, also after a base sync; one titled Version that adds code is normal; the 7 PRs above are all short; both files of value 8 are risky; CRLF
Test files: `test/ship/short-path.test.js`, `test/story/words-only.test.js`, `test/unit/short-path.test.js`

## Critique

Critic: spec-reviewer 22-12 at f2f1d4f57, 8 findings
- 1. Night and the profile that is read: taken → Spec value 2
- 2. A PR without a story had no reader: taken → Spec value 5
- 3. The gate-word list misses most rules: taken, list removed → Spec value 5
- 4. The direct path exists, too much new: taken, smaller → Spec value 3
- 5. The rule's own files were not risky: taken → Spec value 8
- 6. A clean merge hides contradicting rules: taken → Spec value 4
- 7. "Words only" was too loose: taken → Spec value 7
- 8. `chore`, base sync, PR list, `review: "none"`, knob reader, old spec's note: taken → Spec value 6
Critic, second pass 22-12 at 5df6d153, value 1 only, 4 findings, all taken: the exact proof, the version files in the diff, two tests, the old wait.
Owner: agreed 22-12, values fa01081d, main 57b982b4e

## Status

Draft 22-12, critic answered. Both decisions taken as recommended. #1172, #895 and #1175 merged 22-12; before #1174, which rewrites the texts of part F. Tests first: 7229e7aeac267f800a82702742ed5ce0f205022b.
