<!-- template: spec v4 -->
# The roles that exist work, before any new one (#1190, parts E to G)

Feature: every shipped role is started by something, a spec has its own role, and the retro shows what slipped past the main roles.
Belongs to `docs/specs/lowest-cost.md`, whose parts A to D stay as agreed. Concept: **escaped defects**, the findings a later step made that an earlier role should have made.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a role that is broken and nobody notices, a reminder that never goes away, a number read as a verdict.
Goal: the user, 23-12: "Yes, quality first".
Who: every user of trickster; the conversation that starts agents. Notifications: none new. Settings: none new.
Not included: any other new role; a project's own agents (#1198); a model or effort per role (#1101).

## Why three roles do not run
Measured on this project: `runs.jsonl` from 01-12 (4,742 ends of runs with a role), the facts from 24-11, the session files.

| Role | Runs | Why, in the code |
|---|---|---|
| `retro` | none, ever | Only the retro skill's own text mentions `trickster story retro due`, and nothing runs it. The command also works on Sundays only (`dueTodos`, `scripts/story/retro.js`); "after a release" is not in the code. Numbers gathered 3 times, no report ever |
| `docs-checker` | 2 starts, both 27-11 | The skill `docs-check` never names the role, and no step, command or reminder starts the skill |
| `prompt-reader` | 3, the last 03-12 | Only step 6 of `session-end` starts it, after the hand-off, and long sessions are shortened, not ended. `batch.md` only points to "step 6". Its chain worked once |

- "Never started" is exact for `retro` only. The other two started and then stopped.
- `retro` may also be broken: it must write a findings file and has no `Write`. Its role file gives it steps 1 to 3, the skill steps 1 and 2.
- `ci-fixer` (91 rows) and `explore-cheap` (14) are named by no skill or rule as the one to start either. They run on their description alone.

## What the records can show
From 09-12 to 23-12: 131 built stories.

| Role | Counted from the verdicts | Result | Limit |
|---|---|---|---|
| builder | the first card review says CHANGES | 48 of 126 (38%) | some gaps belong to the tests or the spec |
| builder | the first security review says CHANGES | 58 of 113 (51%) | the same |
| card-reviewer | APPROVED on a commit where security says CHANGES | 39 of 269 (14%) | security looks for other things: too high |
| security-reviewer | APPROVED on a commit where the card review says CHANGES | 22 of 269 (8%) | the same the other way |

**They cannot show:**
- what the **critic** missed: only its number of findings is kept, never a spec error found later;
- what the **test-writer** missed: a gap in the tests and one in the code look the same;
- which **reviewer** let a bug through that came out after the merge: a fix story does not name the story that caused it;
- the **kind** of mistake: 452 of 1,769 verdicts name one, in 678 different wordings;
- whether a finding was right.

So the builder comes first, then the card-reviewer. The two shares count different things: the order is a choice, not a proof. The critic and the test-writer stay unranked.

## Use cases
- Wants the weekly look back without remembering it → Spec value 1
- Wants the docs to stay true after many merges → Spec value 1
- Wants to know that a role is dead → Spec value 3
- Has a spec written with the right tools and rules → Spec value 4
- Wants to know which role lets the most through → Spec value 5
- Wants to see whether a changed role got better → Spec value 6

## User journeys
First and daily:
- 1. Seven days after the last retro the conversation reads "Due: retro" 2. it starts the role in the background 3. the user gets one question with five proposals. → test: roles-due
Failure and recovery:
- 1. The retro ends without a report 2. the line is there again at the next check, with the day of that run. → test: roles-due
- 1. A record is torn or gone 2. the note and the numbers leave it out, no error. → test: role-notes
Another person or machine:
- 1. A teammate's clone 2. the docs and learn lines come from its own records, the retro line only on the owner's clone. → test: roles-due
Leaving and off:
- 1. `learn.enabled` is false 2. no learn line. The other two are one line each, and the conversation may leave them. → test: roles-due

## Spec values
1. **One line says what is due** (**reminder**). `trickster story orchestrate` runs at session start, at every agent's end and before Batch done. It prints at most one line, the longest overdue first:

   | Role | Due when | Line |
   |---|---|---|
   | `retro` | 7 days without a report in `retros/`, the owner's clone only | `Due: retro (last report: never; last run: 16-12): start trickster:retro, skill retro` |
   | `docs-checker` | 7 days without a run of the role, and a merge since | `Due: docs check (last run: 27-11): start trickster:docs-checker, weekly pass` |
   | `prompt-reader` | 24 hours without a `learned` fact, and learn on | `Due: learn (last: 03-12): trickster story learn, then trickster:prompt-reader` |
   - No line while that role runs, in a clone whose first record is younger than the period, or with `--limits`.
   - The three rows are one table in one new file. It reads what exists: `retros/`, `runs.jsonl`, the facts. Nothing is stored. A last run is read from `runs.jsonl`: a start without a story leaves no fact.
   - `trickster story learn` with nothing new writes a `learned` fact with no windows, else its line would never go away.
   - A project without `project.owner` counts every clone as the owner's for this line.
   - Unattended the roles run too; the retro's question waits for the return report.
   - `trickster story retro due`, its "Weekly retro" story and the words "after a release" go. The line replaces them.
2. **Texts and roles say the same.**
   - Skill `retro` and its role: the role gathers, writes the five findings, the report and the page (step 1 to step 3.2). The conversation asks, picks and closes. The role gets `Write` for its own files.
   - Skill `docs-check` names `trickster:docs-checker` and keeps two passes: weekly, and on request. The daily one goes: the cheap check already prints `Docs note:` for a changed folder.
   - `batch.md` names `trickster:prompt-reader` itself.
   - Skill `ci-failure` names `trickster:ci-fixer`; skill `feature-build` names `trickster:explore-cheap` for a wide search.
   - **Proof first**: before the line is built, each of the three roles is started once for real and its result goes on the story. One that fails is repaired first.
3. **`trickster doctor` names a dead role** (**dead code, for roles**). Two notes, never an exit code:
   - `note: role <name>: no skill, rule or due line starts it`. A text counts when it holds `trickster:<name>`; the workflow map's reasons and the role's own file do not count.
   - `note: roles without a run in the last 30 days: <names>`. One line for all, days from `state.retentionDays`; nothing in a clone whose first record is younger than 14 days.
   - For a role used on request the second note means "start it once before you rely on it".
   - Only shipped roles. A project's own agents keep the line of the own-agents spec (#1198).
4. **The spec writer gets its caller.** It replaces the general-purpose agents that write specs (about 114 of 189 starts). The role file, its tools and "no agent without a role" are value 2 of the main spec, unchanged. Added here:
   - Rule `feature-spec` and skill `feature-build` say: an agent that writes or changes a spec is `trickster:spec-writer`. The conversation may still write a small one itself.
   - Sonnet, medium effort, as the builder. It gets the story, the branch and the user's answers. It ends with one commit, no push and no agreed mark, and reports open questions with a recommendation.
   - Every claim names its file, and what was only read is marked "not tried".
   - **Trial before it ships** (**planted fault**): three briefs from finished stories, each with one false claim about the code. It must name at least two of the three; else its text is improved and tried again. The result goes on the story.
5. **What slipped past** (**escaped defects**). `trickster story retro gather` adds one block, `slipped`, and three numbers in percent: `slipBuilder`, `slipCard`, `slipSecurity`.
   - Builder: of the stories with a first review in the period, those where a first card or security review said CHANGES.
   - Card and security: of the commits both judged, those one approved and the other sent back. The last verdict of a role on a commit counts.
   - Under 20 cases the number is left out and the block says `too few (<n>)`.
   - The block lists up to ten cases of each (story, commit, both verdicts, the classes if named), and the line `not measurable: spec-reviewer, test-writer`.
   - No new record, no field, nothing filled in by hand.
6. **The weakest first, one at a time.** One of the retro's five findings is about a main role.
   - The first is the builder, then the card-reviewer; after that the role whose number got worse.
   - The retro reads that role's cases and says for each whether the role should have found it. Only those count as evidence.
   - The proposal is one change in that role's file, and it takes something out when it adds something. Its `metric` is the role's number, so the next retro already says whether it helped.
   - The user picks it like any other finding. Nothing changes a role by itself.

## Parts
| Part | One concern | Build items |
|---|---|---|
| E | Every role has a caller: the due line; doctor's notes; the texts | 3 |
| F | The spec writer's caller and its trial | 1 |
| G | What slipped past, in the retro | 1 |

Order: E, F, G, before A to D ("quality first"). F takes the role file of part B along; B keeps the rest.

## Touches
**Files and callers**: new `scripts/story/roles-due.js`; `scripts/story/orchestrate.js` (one call); `scripts/story/retro.js` (`due` goes, `slipped` comes); `scripts/story/retro-lenses.js`; `scripts/story/learn.js`; `scripts/checks/doctor.js`; `bin/trickster.js` (at 260 lines: the call joins an existing line); `scripts/story/workflow-map-others.js`; `hooks/band/rows.mjs` (the new role's icon)
**Texts**: `agents/retro.md`, `agents/spec-writer.md`, `skills/retro/SKILL.md`, `skills/docs-check/SKILL.md`, `skills/ci-failure/SKILL.md`, `skills/feature-build/SKILL.md`, `skills/orchestrate/batch.md`, `rules/feature-spec.md`; new `docs/changes/1190-role-quality.md`
**Old tests**: `test/helpers/legacy-phase3-3.js` (the Sunday story), `test/unit/workflow-map.test.js`, `test/unit/agent-effort.test.js`, `test/unit/budgets.test.js` (the texts' ceilings), `test/docs/retro-intake-parity.test.js`
**Lanes**: story, unit, docs
**Build items**: 5
**Route**: risky (review texts and roles), as the main spec
**In flight**:

| Story | Overlap |
|---|---|
| Main spec, value 2 | already holds the spec writer; here only its caller and trial |
| Main spec, value 8 | writes fix rounds and cost into `retro.js` too: G first |
| #1191 (story model) | changes `doctor.js`, `bin/trickster.js`; the "Weekly retro" story goes anyway |
| #1198 (own agents) | its own note in `doctor.js` for a project's agents; one function each |
| #1174 (structured texts) | rewrites the same skills and roles: whoever merges second takes over the names |
| #1101 (agent settings, merged) | `spec-writer` joins its list of kinds |

**Reuse**: `readAgentRuns`, `readFacts`, `retros/`, `isOwner`, `picksHelped` with `metric`, the running agents' list, doctor's notes. New: one small file, because no existing one knows when a role last ran.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| A story or a scheduled task for each reminder | a story waits unread in a long list; the scheduled-task story was dropped on 19-12 |
| A hook that starts the role | a hook cannot start an agent |
| Reviewers name the guilty role in each verdict | new data by hand, and a guess |
| Delete the three roles | the user wants them connected; after two months doctor's note shows whether that was right |

## Design probe
Uncovered: a role that runs and does its job badly, outside the five main ones → nobody measures it.
General form: a part that nothing calls is reported.
Wins: the retro and the docs check happen; one weak role at a time gets better.
Cost: three small file reads at each check, one Sonnet run a week for each of two roles, one Haiku run a day.
Changeability: a new due role is one row; a new measure is one function.

## Rollout
- No state or config format change. In a clone with older records the line appears at once, in a new project after 7 days.
- Undo: remove the call in `orchestrate.js`; the roles are texts.

## Contract
| Item | Change |
|---|---|
| `trickster story orchestrate` | at most one more line; exit code as today |
| `trickster doctor` | up to two kinds of `note:`; exit code as today |
| `trickster story retro due` | gone: the usage line, exit 1 |
| `gathered.json` | `slipped` and three numbers added |

## Test plan
Journey roles-due (`test/story/roles-due.test.js`):
  1. No report for 8 days on the owner's clone → the retro line; a report from today → none; another clone → none; no `project.owner` → the line
  2. Docs: 8 days and a merge → the line; no merge → none. Learn: 25 hours → the line; off → none; `story learn` with nothing new → gone
  3. Two are due → one line, the longest overdue; the role runs → none; a run without a report → the line with its day; a young clone → none
Journey role-notes (`test/unit/role-notes.test.js`):
  1. A role no text names → the first note; named only in its own file or the map → still the note; every shipped role in this repository → no first note
  2. No run in the kept days → one line with all names; a young clone → none; torn rows and rows of role `unknown` → left out; the exit code stays 0
Rules (`test/unit/retro-slipped.test.js`): first reviews only; both roles on one commit; two verdicts of one role on one commit → the last; 19 cases → `too few (19)`; an archived story counts; `picksHelped` reads a lower share as better
Texts (`test/docs/role-callers.test.js`): skill and role `retro` name the same steps; `docs-check` names its role; `feature-spec` names `spec-writer`; no text mentions `retro due`
Test files: `test/story/roles-due.test.js`, `test/unit/role-notes.test.js`, `test/unit/retro-slipped.test.js`, `test/docs/role-callers.test.js`

## Status
- 23-12: first draft, not agreed. Next: the critic, then the questions.
- Read only, not tried: a start of each of the three roles; whether a subagent may run `story retro report` and `page`; whether the reports behind the verdicts are still there for the retro to read; what most of the 16 runs of `story learn` printed.
- Counted here: runs, facts, verdicts, starts. "About 114 of 189" was given with the job and not counted again.
- 3,568 more rows of role `unknown` in `runs.jsonl` are no lost starts: none has an agent file, a story or tokens.

## Questions for the user
1. **Where does the retro line show?**
   - Only on the owner's clone, as today (Recommended): one retro a project.
   - On every clone: each user is asked.
2. **`assess` starts two agents without a role, on purpose: they judge without our rules. What happens to them?**
   - They stay as the one named exception to "no agent without a role" (Recommended).
   - They get a role: a second new one.
3. **Shall a spec error found later be noted, so the critic can be measured?**
   - Not now (Recommended): the builder and the card-reviewer come first.
   - Yes: one word in the builder's report from now on.
