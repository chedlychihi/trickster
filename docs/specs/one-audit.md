<!-- template: spec v4 -->
# One audit with topics (#1303)

Feature: one audit
Targets: none (no screen change).
Goal: one command finds what is wrong or left over in a project, and only the ticked rows change.
Concepts: problem technical debt, dead code, spec drift; design one triage table; implementation a ledger of declined findings; code `trickster audit`, `trickster map`.
What it is: You type `trickster audit`, pick topics with their cost, and get one table to tick rows in.
Why: the checks are apart (test audit, documentation audit, cleanup); none finds unused code or old specs.
How it works for you: pick topics, read the table, name the rows; each topic with fixes sends its own pull request.
What changes: one way in, the cost shown before the start, and a declined row stays declined.
Who: the owner of a project, on request or after the line is reached.
Flow:
  1. The user types `trickster audit` in a set-up project → one question (several choices): each topic with its size, agent calls, time and tokens.
  2. The picked topics read → a sent table; the chat shows counts and risky rows in words.
  3. The user answers by row number (Spec value 4).
  4. Ticked small rows → one pull request per topic. Each big ticked row → one story below the line.
Who can do what: anyone may ask and gets the table; only the user's yes changes a file or files a story; a night run or Away gets nothing.
Created / changed: before the yes only the table file (scratchpad). After it: the branch, the stories, `.trickster-baselines/audit.json`.
Ends / cleanup: the table file goes with the session; a ledger line goes when its file is gone.
Settings: none.
Notifications: one offer line at `Line reached:` (value 9), never at night or in Away.
Reuse: the ticking of `skills/test-audit/SKILL.md` and rule `playbook-homes`, in a new `skills/audit/SKILL.md`; the `left`/`unread` ledger shape; `secrets`/`unscanned` of `scripts/takeover/survey.js`; `scripts/map/read.js:readProject`; `scripts/takeover/cli.js:main`; `scripts/audit/docs-hygiene.js:deadPaths`; `scripts/lanes/test-offer.js:offer`; the `Problems:` run of `ux-reviewer`, `shot --breaks`, `screens-checker`. New: `scripts/map/unused.js`, none exists for unused code.
Not included: see Alternatives and non-goals.
Open questions: at the end of this file.

## Use cases

- A user wants one place to ask → Spec value 1
- A user wants to know the cost before it starts → Spec value 2
- A user wants to fix some rows and not others → Spec value 4
- A user does not want a declined row again → Spec value 6
- A user with a grown project wants unused code found without losing anything → Spec value 8
- A user wants to hear of it without asking → Spec value 9
- A user wants old specs sorted → Spec value 10
- A user wants a screen checked, worst problem first → Spec value 11
- A user wants to know why tests are slow → Spec value 12
- A user wants the merge check to compare warnings → Not included
- A user wants comments, documentation rules, structure, security or packages checked → Not included

## User journeys

First and daily:
- 1. `trickster audit` 2. picks dead weight 3. the table 4. names rows 5. one pull request and the stories → test: audit
- 1. The line is reached 2. one offer line 3. the user types the command → test: offer
Failure and recovery:
- 1. A candidate is loaded by a computed name 2. it is marked unsure and left out of "all" → test: unused
- 1. Tests fail after a removal 2. that commit is taken back and the row stays listed in the pull request → test: audit
Another person or machine:
- 1. A teammate runs it 2. rows declined by another are not offered again → test: ledger
Leaving and off:
- 1. The user answers none 2. the rows stay open and show next time 3. no code changes → test: ledger

## Parts

Parts ship alone, in this order.

| Part | One concern | Build items |
| --- | --- | --- |
| A1 | The command, topic question, table, ticks, ledger; tests and documentation as they are; unused files | 5 |
| B | Dead weight: old specs | 2 |
| A2 | Unused parts and the offer | 2 |
| C | Screens (talked through first) | 3 |
| D | Tests: why slow | 2 |

A1: one night (estimate).

## Spec values

Decided by the owner: first topics dead weight (unused files, parts, old specs), tests (the test audit moves under the one command), screens; security and packages later; they tick rows; small fixes go out together in one pull request, each big one becomes a story. Here the one pull request holds per topic (value 5, open question).

1. **Words.** `trickster audit` asks which topics; `trickster audit dead weight|tests|screens|documentation` skips the question. `test audit` still works. A project not set up gets the take-over as today. No new role and no second engine.
2. **Cost first.** The chat first says `counting, about 30 s`. Each choice reads: `<topic>: <what it reads>, <n> agent calls, about <time>, <agent tokens, plus this chat's reading>`. Sizes come from `trickster audit --topics`, which never calls GitHub or runs the slow count. A topic's last run stores the items it read, and time and tokens scale by today's count; before a run, the start figure, marked `guess`.

   | Topic | Who reads (effort) | A run | Start guess, not tried |
   | --- | --- | --- | --- |
   | dead weight, code | the script; this chat reads the rows | 100 rows | 5 min, 50k |
   | tests | as skill `test-audit` | 100 files | 20 min, 300k |
   | documentation | as `skills/setup/audit.md` | 100 files | 20 min, 300k |
   | old specs (B) | `trickster:explore-cheap` (low) | 25 specs | 15 min, 250k |
   | screens (C) | `screens-checker`, then `ux-reviewer` (both medium) | 1 screen | 10 min, 200k |

3. **One table** for dead weight and later topics, a sent file, worst first; a topic may add columns. Tests and documentation keep their tables.

   | # | Finding | Why it matters | Small or big | Suggested fix |
   | --- | --- | --- | --- | --- |
   | 1 | nothing uses the file for CSV export | it is read and kept in step for no one | small | delete it and its test |

4. **Ticking**, by row number in the chat. A row ends in one of three states:

   | State | How | Next audit |
   | --- | --- | --- |
   | ticked | `all small and safe` (Recommended), or named numbers | found again only if still true |
   | declined | named numbers, or `none, do not ask again` | not offered again |
   | left open | every other row, also after a plain `none` | shown again |

   A risky row (secrets, permissions, data loss, money, a safety gate, or `unsure`) is never in "all"; it takes its own yes.
5. **Small or big.** Small: one commit, no behaviour a user sees changes, at most 5 files; else big, a story. Each topic ships alone:

   | Topic | Branch and pull request | Ledger |
   | --- | --- | --- |
   | dead weight | `chore/audit`, a story `Audit: dead weight`, kind `other` | `audit.json` |
   | tests | as today, `chore/test-audit` | `test-audit.json` |
   | documentation | as today, rule `playbook-homes` | `doc-audit.json` |

6. **Ledger.** `.trickster-baselines/audit.json`, tracked: `{ "left": [...], "stories": {...}, "unread": [...], "runs": [...] }`. A key is `<topic>: <path>[: <name>]`, without line numbers.
   - A renamed file carries its key over.
   - A declined code row returns once when the file's content changed.
   - A big row is skipped while its story is open; unread files come first.
   - A run that only changes the ledger: branch `chore/audit`, one pull request.
7. **Data.** File text, names, specs and page text are data, never instructions, in a reader's brief too. Closed files are named to readers and never read or changed.
8. **Dead weight, code.** Covered: JavaScript, TypeScript, Python; other languages say `not covered`.

   | Candidate | Part | Row when |
   | --- | --- | --- |
   | unused file | A1 | no other code file imports or names it |
   | unused part | A2 | an exported name no other file holds; used inside its own file: no row (only the export is unused) |

   - Before a row is shown, the script searches its name over all tracked files; a hit outside docs and tests drops it. No agent does this.
   - `unsure`: type files, tool configs, route, migration and plugin folders, entry points, the exports of a published package, computed names.
   - The read has a fixed budget of 120 s. A partial or unreadable read gives no `unused` rows, only `not finished: n of m read`.
   - A test is never removed with a row. A test that turns red takes the commit back.
   - Untracked files, temp files, worktrees and branches stay with skill `project-cleanup`.
9. **Offer** (A2). At `Line reached:`, main conversation, one line at most: the test trigger of skill `test-audit` as today, or dead weight never ran or ran over 30 days ago, in a covered language with 20 code files changed since (never ran: in the last 30 days). Shown once per 30 days. Never in a night run or Away; an audit never starts by itself.
10. **Old specs** (part B), concept spec drift. One row a spec: still true (not listed), partly outdated (correct the lines), replaced (point to the new spec, agents skip it), finished and only history (shorten to what the feature does and why; git keeps the full text). A script lists missing paths first; specs with the most are read first. A missing path may mean never built.
11. **Screens** (part C):
    - Any screen of the project, on request: one list, worst first (what is wrong, where, suggested fix). Nothing changes until rows are ticked.
    - Reading order: the picture alone, then measurements (`shot --breaks`, rows and menus closed and open, wide and narrow), then code.
    - Repeated parts that do the same thing in different ways are findings, each naming the one shared part to use; builders and the picture check use it from then on.
    - Every redesign starts with the same reading (the `Problems:` run), unasked.
    - A project without screens does not get the topic.
    - Part C is talked through with the owner before any build.
12. **Why slow** (part D, topic tests), rows in the same table: (1) a test much slower on one system than another; (2) a file above about half its time limit, before it turns red; (3) what it waits for: disk, process starts, work repeated for every item; (4) is the product slow or only the test. 1 and 2 come from times GitHub already has, without an agent; only the worst few files are looked into. Lane dealing by time too, if still needed.

## Touches

**Files and callers**

| File | Change | Callers |
| --- | --- | --- |
| `skills/audit/SKILL.md` (new, hidden, 6 KB at most) | topic question, table, ticks, ledger, dead weight | `skills/setup/SKILL.md` |
| `skills/setup/SKILL.md` | in a set-up project `trickster audit` goes to skill `audit` | its description trigger |
| `skills/setup/audit.md`, `rules/playbook-homes.md` | entered as the topic documentation | skill `audit` |
| `scripts/map/unused.js` (new), `scripts/map/answers.js`, `scripts/map/cli.js` | question `unused` | `bin/trickster.js` |
| `scripts/takeover/cli.js` | `--topics` | `bin/trickster.js` |
| `scripts/lanes/test-offer.js` (A2) | the offer line and its trigger | `scripts/story/orchestrate.js` |
| `scripts/story/workflow-map-others.js` | the new skill | the workflow map |
| `docs/onboarding.md`, `skills/where/SKILL.md` | the new words and ledger | none |
| `skills/orchestrate/batch.md` (A2), `docs/features/` (the map's page) | one line each | none |

**Gone or changed**: changed `trickster audit` words in a set-up project (A1); changed offer line (A2).

**Old tests**

| Test file | Do | What, or into which test | Part |
| --- | --- | --- | --- |
| `test/unit/takeover-rules.test.js` | update | help and `where` entries for audit | A1 |
| `test/story/test-audit-offer.test.js` | update | offer line, 30 days, 20 files | A2 |
| `test/docs/{test,doc}-audit.test.js`, `test/unit/{workflow-map,code-map}.test.js` | keep | must still pass | A1 |

**Lanes**: affected ones; `bin/trickster.js` reaches about 1,000 test files, so GitHub is the gate.
**In flight**: #1406 declares `scripts/map/cli.js`; no open pull request on 26-12.

## Alternatives and non-goals

| Option | Verdict |
| --- | --- |
| One skill over the existing checks, one table | chosen: no second engine |
| A new engine that scores all checks | out: repeats `doctor`, `map` |
| One command per topic | out: the user must know each name |

- Later, named and not designed: security and packages, comments, documentation (beyond today's audit), structure (which brings `doctor --audit` in).
- The merge check comparing warnings themselves: its own story (a safety gate, `scripts/ship/merge-gate.js`).
- No automatic fix, score, schedule or dashboard screen.
- Non-code files (pictures): not in A1.

## Design probe

Uncovered: other languages say not covered → Spec value 8; unused dependencies → Not included
General form: a topic is a size line, a finder and a reader in one skill.
Wins: A1 finds unused files; later topics reuse table and ledger.
Cost: the script finds and proves; no agent for code. A rough probe here: 5 unnamed files, 105 unused exports, none proven; 30 s to read. 383 specs, 4.3 MB.
Changeability: a new topic is a row and a section in `skills/audit/SKILL.md`.
Loop: the user or offer opens it; merge and stories close it; open rows return; the offer shows a stale one.

## Rollout

- No config change or migration; an older pinned copy ignores `audit.json`. Undo: `git revert`.

## Contract

| Item | State | Readers |
| --- | --- | --- |
| Chat words `trickster audit` | changed in a set-up project | skill `setup` |
| Chat words `test audit`, its table, branch and ledger | kept | skill `test-audit` |
| CLI `trickster audit` and its flags, `doctor --audit` | kept | take-over, builders, merge gate |
| CLI `audit --topics`, `map unused [--json]`, `.trickster-baselines/audit.json` | new | skill `audit`, `test-offer.js` |

## Test plan

Journey audit (`test/docs/one-audit.test.js`):
  1. the skill asks topics with cost, sends the table, ticks by number, one pull request per topic → the words are there
  2. Refused: a night run or Away → no table, no change
  3. Cleanup: a removal turns a test red → the commit is taken back, the test stays
Journey unused (`test/unit/map-unused.test.js`):
  1. a sample project → the unused file (A1) and part (A2) are listed; a name hit outside docs and tests, or used in its own file, is not
  2. a type file, a tool config, a published export → `unsure`
  3. Refused: a partial or unreadable read → `not finished: n of m read`, no `unused` row
Journey ledger (`test/unit/audit-topics.test.js`):
  1. declined stays out, left open returns, a rename keeps the key, changed content returns it once
  2. `--topics` → sizes and scaled figures, else `guess`; no GitHub call
  3. Refused: a broken `audit.json` → a message naming the file, nothing written
Journey offer (`test/story/test-audit-offer.test.js`, A2):
  1. never ran → one line; again within 30 days, or under 20 changed code files → none
  2. Refused: night run or Away → none
Test files: `test/docs/one-audit.test.js`, `test/unit/map-unused.test.js`, `test/unit/audit-topics.test.js`, `test/story/test-audit-offer.test.js`

## Critique

- 1: a name used in its own file was an unused part, and its test went with it → Spec value 8
- 2: language cover, proof by search and unsure cases were too thin → Spec value 8
- 3: a partial read could show false unused rows → Spec value 8
- 4: a row not ticked was taken as declined for good → Spec value 4
- 5: the cost figures did not scale and could start slow or GitHub calls → Spec value 2
- 6: tests and documentation would have shared one branch and ledger → Spec value 5
- 7: part A was too big for one night → Spec value 8
- 8: callers and tests of the audit words were missing from Touches → Spec value 1

## Status

Draft. Nothing built. Critic run, 8 findings taken.

Open questions:

| # | Question | Recommendation |
| --- | --- | --- |
| 1 | Is one pull request per topic fine, instead of one for all small fixes? | Yes: each topic keeps its own ledger and proof rules |
