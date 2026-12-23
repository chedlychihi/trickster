<!-- template: spec v4 -->
# From "built" to "merged" without steps to remember (#1157)

Feature: `trickster ship` says who must read this PR and when; `trickster merge` does the catch-up itself and says who is next.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a merge without a needed reader; a review void after the next merge; "done" for a catch-up that did nothing; a dead reviewer unnoticed.
Goal: after a build nobody has to remember which reviewers, when, and what to run after the merge.
Who: the main conversation. Notifications: none new. Settings: none.
Grouped in: none.
Not included: starting the builder; fixing findings or conflicts; starting a reviewer (the conversation does); the choice of the next story (the list).
B and value 3 need the checklist check (`story-three-things.md`) and the one story order (`story-list-line.md`) of #1191: the build waits for it. Order A, B, C; D any time.

## Measured
This project, 17-12 to 23-12, 90 merged PRs.

| What | Number |
|---|---|
| Ships per PR | median 2, one in ten 5 or more |
| Last reviewer's word to the merge | median 6 min, one in ten over 30 min, longest 70 min |
| `pr-shipper` runs, most of them one command and its report | 75 since 20-12, 3.9% of all cost |

Left: hand-overs between steps.

## What is wrong today

| Place | Today | Effect |
|---|---|---|
| `review-refusal.js:40` | a normal story that was never reviewed is not asked for its card-reviewer | `ready()` names nobody |
| `review-refusal.js:20-24` | code in a PR without a story merges unread | nobody reviewed it, nobody is told |
| The two lens reviews of a risky story | only a line in `notice.md` | no merge check misses them |
| `notice.md:36` | reviewers start right after each ship | another PR merges first, the review is partly void |
| `notice.md:41` | the conversation runs the catch-up after each merge | forgotten, or run twice |
| `notice.md:45` | the conversation never ships; an agent does | 75 agent runs for one command each |
| An open checklist line or small finding | found by the merge, after reviews | a late line voids them |

## Use cases
- Has shipped and wants to know who reads it → Spec value 1
- Has two PRs open and starts the reviewers of the right one → Spec value 2
- Left a checklist line open → Spec value 3
- Has merged and wants the other branches up to date → Spec value 4
- Has a reviewer that stopped without an answer → Spec value 5
- Ships a plain branch without an agent → Spec value 6
- Works without GitHub checks → Spec value 1
- Has a profile without reviews → Spec value 1
- Merges a PR that has no story → Spec value 1
- Was cut off between the merge and the catch-up → Spec value 4

## User journeys
First and daily:
- 1. "Login form" is built, the conversation ships it 2. "Readers: card-reviewer. Its turn: now." 3. it approves 4. `trickster merge 12 --auto` merges, does the catch-up, says who is next. → test: ship-to-merge
- 1. "Search" is shipped while "login form" waits for its merge 2. "Its turn: after login form" 3. that merge ends with "Next: search, start card-reviewer". → test: ship-to-merge
Failure and recovery:
- 1. A reviewer stops without a verdict 2. the conversation gets "start again: card-reviewer for search at 3f2a91c" at once. → test: reader-again
- 1. The machine stops after the merge, before the catch-up 2. `trickster merge 12` again: "already merged", the catch-up, the Next line. → test: ship-to-merge
- 1. The catch-up meets a conflict 2. the merge stays done, the conflict is named with story and file. → test: ship-to-merge
Another person or machine:
- 1. A teammate merges a PR on GitHub 2. the next ship or merge reads the turn from GitHub. → test: ship-to-merge
Leaving and off:
- 1. A story on hold keeps its PR 2. it holds up nobody's turn. → test: ship-to-merge

## Spec values
1. **Who must read it: one function**, `rolesNeeded()`, asked by ship, by the merge check and by `trickster next`. It returns the names a verdict is stored under.

   | Change | Readers |
   |---|---|
   | normal, never reviewed or reviewed before | `card-reviewer` |
   | short text | `card-reviewer`; a steering text: `security-reviewer` |
   | long text with a steering text | both |
   | strict profile, or a diff that cannot be read | both |
   | risky story | both, `card-reviewer/windows-process` and `card-reviewer/performance` |
   | profile with `review: none` | as today: short text, steering text, a risky change and a story reviewed before keep the readers above; only a never reviewed normal change needs none |

   - **No story**: a PR that needs a reader is refused, code too: `PR #12 has no story, so nobody can review it. Run trickster story add "<title>", then trickster story set <id> --branch <branch>`. A short, steering or strict one keeps today's text.
   - One message names every missing reader, for a plain merge, `--auto` and the train.
   - `rolesNeeded({ found, story, strict, reviewed, review })` → role names, pure; one caller-side helper builds the inputs for merge, ship and `next`.
   - A lens approval stays over a clean merge of the base, by the card-reviewer's rule: `atGate` returns carried lenses as its own field `lenses` (`carryOf` with role "card"), never in `roles` or `fact`.
   - The `approved` fact is written as today, without the lenses: `READERS` stays two and `review-settle.js` does not change. The merge check asks for the lenses itself; that fact never stands in for them.
   - The user's accept covers the card-reviewer and both lenses, never the security-reviewer. New: today it also covers a steering text (`review-refusal.js:39`).
   - A screen story: ship names the picture check first, then the readers, as the start check demands today.
2. **When**: a review starts only at the PR's turn to merge. The turn goes by the story order: the first shipped, unmerged story that can go on.
   - Passed over, so it holds up nobody:

     | Story | Until |
     |---|---|
     | on hold, or waits for the user's answer | that ends |
     | open lines (value 3) | the last one closes |
     | a CHANGES at its current head | a new head is shipped |
     | a red required check at its head | the check is green |
     | risky, approved, waits for the user's merge | it is merged |

   - Ship ends with two lines:
     `Readers for "search" at 3f2a91c04: card-reviewer, security-reviewer`
     `Its turn: after "login form" (PR 12)` or `Its turn: now, start them`
   - A passed-over story: `Its turn: none yet, <reason>`. GitHub unread: `Its turn: unknown, GitHub not read`.
   - `trickster next <id>` prints Readers, never the turn.
   - Readers whose approval counts are left out. None left: `Readers: none missing`.
   - It is a line, not a gate.
3. **Open lines first**: checklist lines and unanswered small findings (`Refusal.lows`). Ship asks only the checklist check and `Refusal.lows`; a missing review, a CHANGES or a check is no open line. With open lines it ships and prints their commands, no readers: `No review yet: 2 lines open`. Once all are closed, ship or `trickster next <id>` names the readers.
4. **The merge does the catch-up**, after it released its lock: after the last queued merge, or at the end of the train. In between it would move the next queued PR's branch and keep its worktree.
   - Only the outermost `around` (no `cause.fromQueue`) runs `after-merge.js`, after its queue. `merge.js` and both trains only push `{pr, sha}` to one array, `cause.landed`, right after the merge and before the tag; `again()` and `train.main()` get that array.
   - Once per different merge sha (a GitHub train has one, a local train one per PR), read from GitHub (`mergeCommit`) as the train does. Then one Next line.
   - `trickster merge <pr>` on a merged PR merges nothing: `PR #12: already merged`, the catch-up, the Next line, exit 0. A closed PR is refused as today.
   - A failure after the merge (tag, install) still runs the catch-up, then reports its error with today's code.
   - It prints the catch-up's lines word for word: with `syncScope: none` "skipped: syncScope none".
   - A conflict, a dirty folder or a failure never makes the merge fail: `catch-up not finished: trickster story catch-up --merged <sha>`.
   - The Next line: `Next: "search" (PR 14), start card-reviewer`, or `ship it again first` when the catch-up moved its branch. None waiting: `Next: nothing waits`.
5. **A reviewer that stopped without a verdict** is named again at every such stop. The stop hook queues one line for the conversation:

   | Case | Line |
   |---|---|
   | it started no background command | `start again: <role>[, Lens: <name>] for <title> at <head>` |
   | a background command it started is still listed | `<role> stopped while its command <x> may still run: wait or start again` |
   | a ux-reviewer that only drew | none, as today |

   - The list never learns that a command ended by itself: "may". Its row gets the starting agent's id.
   - Silent stops count per role and lens. At the second one the question of today comes too.
6. **Who ships**: `notice.md` and the skill say: the conversation runs `trickster ship` in the background when nothing is red. `trickster:pr-shipper` is for a conflict or a red check only.
   - `notice.md:36` says "review only at the PR's turn to merge"; line 41 drops the catch-up command.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | `rolesNeeded()` in the merge check, the refusal without a story, the lens approvals | 3 |
| B | Ship's lines: readers, turn, open lines | 1 |
| C | Merge: catch-up and next; a merged PR | 2 |
| D | A silent reviewer is named again; texts | 2 |

One PR; the parts are its checklist. D's texts can ship first.

## Touches
**Files and callers**:
- A: `scripts/checks/short-path.js` (home of `rolesNeeded`; callers `scripts/ship/approval-carry.js`, `scripts/story/next.js`, `scripts/story/mains.js`, `scripts/story/overlap.js`); `scripts/ship/review-refusal.js`; `scripts/ship/approval-carry.js`
- B: `scripts/ship/ship.js`; new `scripts/ship/turn.js` (order in, whose turn out)
- C: new `scripts/ship/after-merge.js` (catch-up, Next line), called from `scripts/ship/merge-queue.js`; `merge.js` (a merged PR), `train.js`, `train-github.js` (`cause.landed`)
- D: `scripts/hooks/agent-gates.js`; `scripts/story/agent-pulse.js` (the row's agent id)
- `train.js`, `merge.js`, `train-github.js`, `agent-gates.js` and `ship.js` have 247 to 259 lines: they only get calls

**Texts**: `skills/orchestrate/notice.md`, `skills/ship-a-branch/SKILL.md`, `agents/pr-shipper.md`, `docs/checks.md`; new `docs/changes/1157-built-to-merged.md`
**Old tests**: `test/unit/`: `short-path`, `gaps-run-21-12`, `phase5c-checks-router`; `test/story/guardrails-rounds.test.js`; `test/ship/dropped-verdicts.test.js`; `test/docs/`: `orchestrate-skill`, `phase4b-docs`, `phase4b-docs-targets`, `switch-part-f`; the merge tests below**Lanes**: ship, merge, story, unit, docs
**Build items**: 8
**Route**: risky (the merge check)
**In flight**: #1190 edits `notice.md` too

**Reuse**: `readersOf`, `askedOf`, `verdictAt`, `Refusal.lows`, `catchUp`, the merge queue's loop, the hook's queue to the conversation. New: whose turn it is.

**Merge tests** (lists: `finish-command-tests.md`), measured 23-12: without a card-reviewer's verdict 84 tests in 29 files turn red; code without a story, first 28 of 61 files of `test/merge/`, 48 tests in 10 files. Not measured: that refusal in the other 33 files and in `test/ship/` (part A does it first); lens approvals.
- All get story and both approvals from `secured(p, { branch, sha })` (`test/helpers/secured.js`), once per PR, where the file makes it. Today: security-reviewer and story 1 only; it takes `story` too (`add: false` where the fixture has one).
- First commit of A: the helper and its calls, still green; then the check.

## Not taken
| What the bigger version adds | Reason |
|---|---|
| `trickster finish <story>`: one command that ships, waits, merges and catches up | the conversation starts the reviewers: it is typed twice anyway, and needs its own lock, wait and queue |

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| The command starts the reviewers | not seen, not stoppable from the app |

## Design probe
Uncovered: a hotfix shipped outside the order → its turn follows its place in the list.
General form: each command ends with who does what next.
Wins: about 70 agent runs fewer in three days. Fewer reviews repeated after a conflict; not measured.
Cost: a merge takes up to a minute longer with a catch-up; a normal story without a review, or code without a story, no longer merges.
Changeability: a new kind of reader is one row in `rolesNeeded()`.

## Rollout
- No state, config or format change.
- Open PRs: a normal story needs a verdict now, code a story; the refusal says what to run. Lens reviews already given count.
- Undo: the older version.

## Contract
| Item | Change |
|---|---|
| `trickster ship` | two more lines at the end; codes as today |
| `trickster merge` | runs the catch-up, two more kinds of lines; a merged PR: exit 0; other codes as today |
| the merge's refusal | names the card-reviewer of a never reviewed story, the lenses, and a missing story |

## Test plan
Journey ship-to-merge (`test/ship/ship-to-merge.test.js`), fake `gh`, real git:
  1. Each row of value 1: ship's names and the merge's missing names are the same list; all approved → merged
  2. No story, code change → refused with both commands; linked and approved → merged
  3. Risky story, one lens missing → plain merge, `--auto` and train all refuse and name it; the user's accept → no lens asked, the security-reviewer still
  4. Two shipped stories → "now" and "after …"; the first merges → "Next: …". One row per line of value 2's table: the first is passed over, the second's turn is now; CHANGES, fix shipped → its turn: now
  5. An open line, an unanswered finding → shipped, no readers; closed, `next` → them
  6. Merge with `syncScope` touching, none, a conflict, a dirty folder → merged each time, the catch-up's own words
  7. Killed between merge and catch-up → the same command again: same end, no second merge; the tag fails → catch-up, then today's error and code
  8. Two queued merges, `syncScope: touching` → both worktrees cleaned up, one catch-up per sha, one Next line
  9. Local train of three, one left out → a catch-up for each merged one, none for the other; GitHub train → one in all
Journey reader-again (`test/story/reader-again.test.js`):
  1. A stop without a verdict → one line with role, lens, title and head; the second stop of that role and lens → the line and the question; one stop each of two lenses → no question
  2. A background command it started, its row made through the hook → "may still run"; another agent's command → "start again"
  3. A ux-reviewer that only drew → no line
Rules, roles-needed: each row; `review: none` with a short text, a steering text, a risky change, a story reviewed before, a new one: a test each; an unread diff; a lens approval over a clean base merge, and over one that touches the PR's files
Test files: `test/ship/ship-to-merge.test.js`, `test/story/reader-again.test.js`, `test/unit/roles-needed.test.js`

## Status
- 23-12: two commands, `ship` and `merge`, each with all its own steps. The second critic's 8 findings are in; ready to agree.
- Decided unattended: code without a story is refused (the stricter way).

## Critique
Critic: spec-reviewer at 76b2a8531e383a20bfc1057c75c56faeb29f0e76, 7 findings; its smaller version is taken
- 1 taken: no second queue; the merge's own queue stays, its catch-up runs inside it → value 4.
- 2 taken: reviews start at the PR's turn → value 2.
- 3 taken: one `rolesNeeded()`, with never reviewed stories and lenses → value 1.
- 4 falls away: no exit codes → Not taken.
- 5 taken: a silent reviewer is named again; the wait falls away → value 5.
- 6 taken: open lines are read before the reviews → value 3.
- 7 taken: the catch-up's own words, the text for shipping, no `finishWait`, no `--dry` → values 4 and 6.

Critic: spec-reviewer 23-12 at 7a452869, 8 findings, all taken
- 1: code without a story merged unread → taken, value 1 "No story", test 2; its red tests under Touches, measured in part.
- 2: `review: none` was not as today → taken, value 1's last row, one rule test per case.
- 3: no way back after a kill between merge and catch-up → taken, value 4, test 7.
- 4: a catch-up between queued merges moves the next branch → taken, value 4, test 8.
- 5: a stuck story held up the turn; the claim on void reviews was not measured → taken, value 2's table, test 4, Design probe.
- 6: the silent reviewer's line did not always come, its command was not known → taken, value 5, Touches D, reader-again 1 to 3.
- 7: lens names, the approved fact and the accept were open → taken, value 1, test 3.
- 8: files near 260 lines, the helper's record → taken, Touches C and the table of merge tests.

Critic: spec-reviewer 23-12 at 14c03677, 6 findings, all taken
- 1: a CHANGES stayed open, so the re-review never got a turn → value 2's table, test 4.
- 2: "the merge's own check" could mean every check → value 3.
- 3: the catch-up had no single caller → value 4, Touches C.
- 4: the inputs of `rolesNeeded()` and carried lenses were open → value 1.
- 5: outputs for no turn, unread GitHub and nothing waiting; `next` → values 2 and 4.
- 6: how the red tests get approvals → Touches; the helper also needs `story`, it is fixed to story 1 today.
Owner: recommended answers, unattended 23-12, values 098c252d, main 571073bcd
