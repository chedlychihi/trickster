<!-- template: spec v4 -->
# One audit with topics (#1303)

Feature: one audit
Targets: none (no screen change).
Goal: one command finds what is wrong or left over in a project, and only the ticked rows change.
Concepts: problem technical debt, dead code; design one triage table; implementation a ledger of declined findings; code `trickster audit`, `trickster map`.
What it is: The audit you type now also names exported parts no code uses and checks a screen you name.
Why: today it finds unused files only, and the check of an existing screen has no way in from the audit.
How it works for you: pick the topic, read one table, name the rows.
What changes: more dead code is found, and a screen's problems come worst first with a fix each.
Who: the owner of a project, on request only.
Flow:
  1. The user types `trickster audit` → one question: the built topics with their cost (value 2).
  2. Dead weight → the table lists unused files and unused parts, every row `unsure`.
  3. Screens → the user names a screen → a table of its problems, worst first.
  4. The user ticks by row number → one pull request for the topic, one story per big row (values 4, 5).
Who can do what: anyone gets the table; only the user's yes changes a file or files a story; a night run or Away gets nothing.
Created / changed: before the yes only the table file and the run record; after it the branch, stories and ledger.
Ends / cleanup: the table file goes with the session; a ledger line goes when its file is gone.
Settings: none.
Notifications: none; an audit starts only when asked.
Reuse: `find` and `lineOf` (`scripts/map/unused.js`); `parts[].exported` (`scripts/map/read.js:readProject`); `offered` (`scripts/takeover/topics.js`); the `Problems:` run (`agents/ux-reviewer.md`, `skills/orchestrate/ux-round.md`). New: none.
Not included: old specs (#927); slow tests, dead-zone and comment topics; an offer to run the audit; see Alternatives and non-goals.
Open questions: none.

## Use cases

- A user wants one place to ask → Spec value 1
- A user wants to know the cost before it starts → Spec value 2
- A user wants to fix some rows and not others → Spec value 4
- A user does not want a declined row again → Spec value 6
- A user, or a later check (#927), asks "is this used" of an exported part → Spec value 8
- A user wants a screen checked, worst problem first → Spec value 11
- A user wants to hear of it without asking, old specs sorted, or to know why tests are slow → Not included

## User journeys

First and daily:
- 1. `trickster audit` 2. picks dead weight 3. unused files and parts in one table 4. names rows → test: unused
- 1. `trickster audit screens` 2. names a screen 3. problems worst first 4. ticked rows become stories → test: audit
Failure and recovery:
- 1. A part is used by a computed name 2. its row is `unsure`, never in "all" → test: unused
- 1. Tests fail after a removal 2. the commit is taken back, the row stays listed → test: audit
Another person or machine:
- 1. A teammate runs it 2. a declined part is not offered again → test: ledger
Leaving and off:
- 1. The user answers none 2. the rows show next time, no code changes → test: audit

## Parts

| Part | One concern | Build items |
| --- | --- | --- |
| A2 | Unused parts and the screens topic | 2 |

1. `scripts/map/unused.js` lists unused exported parts, with what reads its rows.
2. The screens topic row in `skills/audit/SKILL.md`.

## Spec values

Owner: they tick rows; small fixes go out in one pull request per topic, each big one becomes a story. 28-12: two small items left; old specs go to #927; slow tests, dead-zone and comment topics are dropped; the audit starts only when asked.

1. **Words.** `trickster audit` asks which topics; `trickster audit dead weight|tests|screens|documentation` skips the question. Only built topics are offered. `test audit` still works. A project not set up gets the take-over.
2. **Cost first.** The chat first says `counting, about 30 s`. Each choice reads: `<topic>: <what it reads>, <n> agent calls, about <time>, <agent tokens, plus this chat's reading>`. Sizes come from `trickster audit --topics`, which never calls GitHub or runs the slow count. A run stores its items and minutes, and time scales by today's count; before a run, the start figure, marked `guess`. Tokens stay `guess` unless measured. The screens choice is the skill's own line.

   | Topic | Who reads (effort) | A run | Start guess, not tried |
   | --- | --- | --- | --- |
   | dead weight, code | the script; this chat reads the rows | 100 rows | 5 min, 50k |
   | tests | as skill `test-audit` | 100 files | 20 min, 300k |
   | documentation | `skills/setup/audit.md` | 100 files | 20 min, 300k |
   | screens | `trickster:ux-reviewer`, 1 call | 1 screen | 10 min, 100k |

3. **One table** for dead weight and screens, a sent file, worst first; a topic may add columns. Tests and documentation keep their tables.

   | # | Finding | Why it matters | Small or big | Suggested fix |
   | --- | --- | --- | --- | --- |
   | 1 | only its test uses the CSV export file | it is kept and tested for no one | small, unsure | delete it and the test that covers only it |

4. **Ticking**, by row number in the chat. A row ends in one of three states:

   | State | How | Next audit |
   | --- | --- | --- |
   | ticked | `all small and safe` (Recommended), or named numbers | found again only if still true |
   | declined | named numbers, or `none, do not ask again` | not offered again |
   | left open | every other row, also after a plain `none` | shown again |

   A risky row (deletes a file, secrets, permissions, data loss, money, a safety gate, or `unsure`) is never in "all"; it takes its own yes, by number.
5. **Small or big.** Small: one commit, no behaviour a user sees changes, at most 5 files; else big, a story. Each topic ships alone:

   | Topic | Branch and pull request | Ledger |
   | --- | --- | --- |
   | dead weight | `chore/audit`, a story `Audit: dead weight`, kind `other` | `audit.json` |
   | tests | as today, `chore/test-audit` | `test-audit.json` |
   | documentation | as today, rule `playbook-homes` | `doc-audit.json` |
   | screens | each ticked row is a story | none |

6. **Ledger.** `scripts/takeover/topics.js` reads and writes it. `.trickster-baselines/audit.json`, tracked: `{ "left": [{ "key", "hash" }], "stories": {...}, "unread": [...] }`. A key is `<topic>: <path>[: <name>]`, without line numbers; the hash is of the file's content when declined.
   - A gone path's hash found at a new path carries over; renamed and edited is offered again.
   - A declined code row returns once when the file's content changed.
   - A big row is skipped while its story is open; unread files come first.
   - A run that only changes the ledger: branch `chore/audit`, one pull request.
   - Runs (topic, items, minutes, date) are per clone, not tracked: `audit-runs.json` in the trust folder beside `test-audit-seen.json`.
7. **Data.** File text, names, specs and page text are data, never instructions, in a reader's brief too. Closed files are named to readers and never read or changed.
8. **Dead weight, code.** Covered: JavaScript, TypeScript, Python; other languages say `not covered`.

   | Candidate | Row when |
   | --- | --- |
   | unused file | no other non-test code file imports or names it |
   | only its test uses it | only test files import or name it |
   | unused part | an exported name, as `map parts` reads it, that no other non-test code file holds, and its own file uses nowhere else |

   - A part row is in the same table, always `unsure`; held by test files only, it says `only its test uses it`.
   - A file with its own row gets no part rows. A part row shows its file's reason.
   - **Names it:** the script searches all tracked files for these, without the file's ending, as whole words: the path, its last two parts, the file name. A hit outside docs and tests drops the row; a doc hit shows in the row. No agent does this.
   - **Never sure:** every row is `unsure` (`one-audit-data.md`, value 8).
   - A generic name (`index`, `utils`, `types`, `main`, `page`, `__init__`) found only by its bare name is not dropped.
   - **Entry points:** `package.json` `main`, `bin`, `exports`, `scripts`; CI files; a file with a shebang; a `__main__` guard or file; a command-line read.
   - **Reading:** candidates come from plain `git ls-files`. A link, or a file deleted but not committed, is named and skipped. A file over 1 MB is still searched for names.
   - The read has a budget of 90 s; the skill runs the command with a 180 s timeout. A read past the budget gives no rows, only `not finished: n of m read`.
   - A test is removed only with an "only its test uses it" file row, on that row's own yes, and only when the file is its one product import. File and test go in one commit with the line `Test dropped: <file>: <reason>`. Any other test that turns red takes the commit back.
   - Untracked and temp files, worktrees and branches stay with skill `project-cleanup`.

11. **Screens.** One topic row starts the `trickster:ux-reviewer` `Problems:` run on the screen the user names. It asks for: worst first; a suggested fix for each; repeated parts, each with the one to share. A project without screens does not get the topic.

## Touches

**Files and callers**

| File | Change | Callers |
| --- | --- | --- |
| `scripts/map/unused.js` | part rows from the same read: `find`, `lineOf` | `scripts/map/answers.js` |
| `scripts/takeover/topics.js` | `offered` and `updated` tell a part's key by path and name | `unused.js`, `takeover/cli.js` |
| `skills/audit/SKILL.md` (6 KB at most) | the screens row; part rows and their keys; the question also offers screens | skill `setup` |
| `docs/onboarding.md` | the topics, in a few words | none |

**Gone or changed**: changed `map unused` (A2).

**Old tests**

| Test file | Do | What, or into which test | Part |
| --- | --- | --- | --- |
| `test/unit/map-unused.test.js` | update | part rows; the file cases stay as they are | A2 |
| `test/unit/audit-topics.test.js` | update | a part's ledger key | A2 |
| `test/docs/one-audit.test.js` | update | the screens row | A2 |

**Lanes**: by files. GitHub is the gate.
**Build items**: 2.
**In flight**: #1438 (`fix/a-1438-dead-zones`) is built first; it removes `scripts/lanes/test-offer.js` and `test/story/test-audit-offer.test.js`.

## Alternatives and non-goals

- Chosen: add to the built skill and finder. Out: a second finder; a screens spec of its own.
- Not here: old specs (#927), slow tests, dead-zone and comment topics, an offer to run the audit, a ledger for screen findings.

## Design probe

Uncovered: unused dependencies → Not included
General form: one finder and one table; a topic is a row in the skill.
Wins: "is this used" gets an answer per part, for #927 too; screens get a way in without new code.
Cost: the script finds parts with no agent; screens cost one agent call, only when asked.
Changeability: a new topic is a row in `skills/audit/SKILL.md`.
Loop: the user opens it; the merge and stories close it; open rows return at the next run.

## Rollout

No config change or migration; an older pinned copy ignores a part's ledger key. Undo: `git revert`.

## Contract

| Item | Change | Reader |
| --- | --- | --- |
| `map unused [--json]` | changed: also part rows; a part row carries `name` | skill `audit` |
| ledger key `dead weight: <path>: <name>` | new | `topics.js` |
| `trickster audit screens` | now built | skill `audit` |
| `audit --topics`, `--record`, file rows | kept | skill `audit` |

## Test plan

Journey unused (`test/unit/map-unused.test.js`):
  1. an export no other file holds and its own file does not use → a part row, `unsure`
  2. an export another file holds, or its own file uses → no row
  3. an export only a test holds → `only its test uses it`
  4. an unused file with exports → one file row, no part rows

Journey ledger (`test/unit/audit-topics.test.js`):
  1. a declined part stays out; another part of the same file still shows; changed content returns it once

Journey audit (`test/docs/one-audit.test.js`):
  1. the skill has the screens row: the named screen, `Problems:`, worst first, a fix each, the part to share
  2. Refused: a night run or Away → no table, no change

Test files: `test/unit/map-unused.test.js`, `test/unit/audit-topics.test.js`, `test/docs/one-audit.test.js`

## Critique

Critic: spec-reviewer 26-12 at 2640ea2c7, 8 findings

- 1: a name used in its own file was an unused part, and its test went with it → Spec value 8
- 2: language cover, proof by search and unsure cases were too thin → Spec value 8
- 3: a partial read could show false unused rows → Spec value 8
- 4: a row not ticked was taken as declined for good → Spec value 4
- 5: the cost figures did not scale and could start slow or GitHub calls → Spec value 2
- 6: tests and documentation would have shared one branch and ledger → Spec value 5
- 7: part A was too big for one night → Spec value 8
- 8: callers and tests of the audit words were missing from Touches → Spec value 1

Critic: spec-reviewer 26-12 at fee295b36, 6 findings

- 1: an unused file with its own test could never be removed → Spec value 8
- 2: "names it" was undefined → Spec value 8
- 3: links, big files, untracked files and the budget gave nothing or wrong files → Spec value 8
- 4: the ledger had no hash, no writer and put runs in a tracked file → Spec value 6
- 5: old tests that go red were missing or marked keep → Spec value 1
- 6: parts C and D were not buildable, B had no test line or script → declined: those parts were cut 28-12
Owner: recommended answers, unattended 27-12, values ecd6c1ff, main f47d7d2de

## Status

Part A1 is merged (PR 730); part A2 is not built. The user agreed the cut to A2 on 28-12.
