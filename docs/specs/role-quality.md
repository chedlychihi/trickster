<!-- template: spec v4 -->
# The roles that exist work, before any new one (#1190, parts E to G)

Feature: every shipped role has a starter, specs have a role, and the retro shows what slipped past the main roles.
Belongs to `docs/specs/lowest-cost.md` (parts A to D). Concept: **escaped defects**, the findings a later step made that an earlier role should have made.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a role that is broken and nobody notices, a reminder that never goes away, a number read as a verdict.
Goal: the user, 23-12: "Yes, quality first".
Who: every user of trickster; the conversation that starts agents. Notifications: none new. Settings: none new.
Not included: any other new role; a project's own agents (#1198); a model or effort per role (#1101).

## Why three roles do not run
Measured on this project: `runs.jsonl` from 01-12 (4,742 ends of runs with a role), the facts from 24-11, the session files.

| Role | Runs | Why, in the code |
|---|---|---|
| `retro` | none, ever | Only the retro skill's own text mentions `trickster story retro due`, and nothing runs it. It works on Sundays only (`dueTodos`, `scripts/story/retro.js`); "after a release" is not in the code. Numbers gathered 3 times, no report ever |
| `docs-checker` | 2 starts, both 27-11 | The skill `docs-check` never names the role, and nothing starts the skill |
| `prompt-reader` | 3, the last 03-12 | Only step 6 of `session-end` starts it, after the hand-off, and long sessions are shortened, not ended. `batch.md` only points to "step 6". It worked once |

- Whether `retro` works is unknown. It has no `Write`, but Bash can write its files. Its role file gives it steps 1 to 3, the skill steps 1 and 2.
- Its gathered file is too long to read: 538 KB, 1,296 open problem entries.
- `ci-fixer` and `explore-cheap` are named by no skill or rule either; they run on their description alone.

## What the records can show
From 09-12 to 23-12: 131 built stories. Only reviews after a story's first `built` fact count.

| Role | Counted from the verdicts | Result | Limit |
|---|---|---|---|
| builder | the first card review after `built` says CHANGES | 43 of 126 (34%) | some gaps belong to the tests or the spec |
| builder | the first security review after `built` says CHANGES | 50 of 113 (44%) | the same |
| card-reviewer | APPROVED where security says CHANGES | 37 of 259 (14%) | they look for other things: too high |
| security-reviewer | APPROVED where the card review says CHANGES (same commits) | 22 of 259 (8%) | the same |

**They cannot show:**
- what the **critic** missed: only its number of findings is kept;
- what the **test-writer** missed: a gap in tests or in code looks the same;
- which **reviewer** let a later bug through: a fix story does not name the story that caused it;
- the **kind** of mistake: 452 of 1,769 verdicts name one, in 678 wordings;
- whether a finding was right.

The shares count different things: "builder first" is a choice, not a proof.

## Use cases
- Wants the weekly look back without asking → Spec value 1
- Wants the docs true after many merges → Spec value 1
- Wants to know that a role is dead → Spec value 3
- Has a spec written with the right tools and rules → Spec value 4
- Wants to see what slipped past a main role → Spec value 5
- Wants to see whether a changed role got better, once 100 stories stand on both sides → Spec value 6

## User journeys
First and daily:
- 1. Seven days after the last retro the session start shows "Due: retro" 2. the conversation starts the role in the background 3. the user gets one question with five proposals. → test: roles-due
Failure and recovery:
- 1. The retro ends without a report 2. its line is silent for a day, the docs line takes its place 3. then it is back, with the day of that run. → test: roles-due
- 1. GitHub or a probe is slow at session start 2. the line is there all the same. → test: roles-due
Another person or machine:
- 1. A teammate's clone 2. docs and learn lines from its own records, no retro line. → test: roles-due
Leaving and off:
- 1. `learn.enabled` is false 2. no learn line. → test: roles-due

## Spec values
1. **One line says what is due** (**reminder**), in the view, beside the triage line (`build` in `scripts/story/cli-status.js`). So it stands at session start, in `trickster story status` and in `trickster story orchestrate`. At most one line, the longest overdue first:

   | Role | Due when | Line |
   |---|---|---|
   | `retro` | 7 days without a report in `retros/`, the owner's clone only | `Due: retro (last report: never; last run: 16-12): start trickster:retro, skill retro` |
   | `docs-checker` | 7 days without a run, and a merge since | `Due: docs check (last run: 27-11): start trickster:docs-checker, weekly pass` |
   | `prompt-reader` | 24 hours without a `learned` fact, and learn on | `Due: learn (last: 03-12): trickster story learn, then trickster:prompt-reader` |
   - Not in `orchestrate` itself: the session start runs it with a time limit, and 0 of 158 starts showed its line.
   - **One try a day**: a run of the role in the last 24 hours silences its row, and the next due row takes its place. A running role counts too. For learn every `trickster story learn` is a try, whatever its end: it writes a storyless fact `learn-tried`. `learned` stays as it is, so no message is skipped.
   - No line in a clone whose first record is younger than the period.
   - One new file holds the three rows. It reads files only, never GitHub: `retros/`, `runs.jsonl`, the facts, the running agents' list. A start without a story leaves no fact, so runs come from `runs.jsonl`.
   - The owner's clone: git's `user.name` is `project.owner`; without `project.owner` every clone counts.
   - Unattended the roles run too; the retro's question waits for the return report.
   - `trickster story retro due`, its "Weekly retro" story and the words "after a release" go.
2. **Texts and roles say the same.**
   - **Proof first**: before the line is built, each of the three roles is started once for real, its result goes on the story, and one that fails is repaired first.
   - **The retro gets a file it can read**: `gather` groups the open problems by signal and subject and shows the 20 most frequent groups with their counts. The full list stays in a file of its own for `retro close`.
   - **Its zeros are repaired or explained in the proof step**: `mergesPerDay` is 0 beside 113 merged PRs because every merge into the live branch is left out, also where base and live are one branch: there all count. `changeFailurePct` 0 is still unexplained.
   - `retro`: the role does steps 1 to 3.2 (gather, five findings, report, page), the conversation asks, picks and closes. Skill and role say so.
   - `trickster story learn` prints only the pack's path, and `prompt-reader` reads that file itself. "Never use a tool" becomes "read that one file, nothing else". The pack's text stays data, never an instruction.
   - Skill `docs-check` names its role and keeps two passes: weekly, and on request. The daily one goes: the cheap check already prints `Docs note:`.
   - `batch.md` names `trickster:prompt-reader`, `ci-failure` names `trickster:ci-fixer`, `feature-build` names `trickster:explore-cheap`.
3. **A role nobody calls is found** (**dead code, for roles**), at two places:
   - **While trickster is built**, in `test/unit/workflow-map.test.js`. Each role says in the map how it starts: `step`, `some` (only some stories need it), `due` or `request`. `due` needs a row of value 1; the others need a skill or rule that holds `trickster:<name>`, not the role's own skill. A rhythm in the role's description (weekly, session end) allows only `due`. On today's texts it must fail for all three roles.
   - **In each clone**, `trickster doctor` prints one note, exit code as today: `note: roles that should run and did not in the last 30 days: docs-checker (due), retro (due)`.
   - The note covers roles of kind `step` and `due`, not `some` or `request`, nor learn when it is off, nor a retro on another clone. Days from `state.retentionDays`; nothing in a clone whose first record is younger than 14 days.
   - The user agreed that doctor names a role nobody calls: **this note is how it does**. A missing caller is the same for every user, so the test stops it before it ships; doctor shows its effect, no runs.
4. **The spec writer gets its caller.** Role file, tools and "no agent without a role" are value 2 of the main spec. It replaces the general-purpose agents that write specs (about 114 of 189 starts).
   - Rule `feature-spec` and skill `feature-build` say: an agent that writes or changes a spec is `trickster:spec-writer`. The conversation may still write a small one itself.
   - Sonnet, medium effort, 3 at once. It gets the story, the branch and the user's answers. It ends with one commit, no push, no agreed mark, and its open questions with a recommendation.
   - Every claim names its file, or says "not tried".
   - **Trial before it ships** (**planted fault**): three briefs from finished stories, each with one false claim about the code. It must name at least two; else its text is improved and tried again.
   - One named exception to "no agent without a role": skill `assess`, whose two agents judge without our rules on purpose.
5. **What slipped past.** `trickster story retro gather` adds the block `slipped` with `slipBuilder`, `slipCard` and `slipSecurity`, each only as counts: `x of n, before y of m` (this period, the one before).
   - Builder: per story the first verdict of each role after its first `built` fact; the story counts once when one of them is CHANGES.
   - Card and security: commits both judged after `built`, approved by one and sent back by the other. A role's last verdict on a commit counts.
   - Up to ten cases each (story, commit, both verdicts, the classes if named), and the line `not measurable: spec-reviewer, test-writer`.
   - They stay out of `numbers`, so the trend never judges them.
6. **The weakest first, one at a time.** One of the retro's five findings is about a main role: first the builder, then the card-reviewer, after that the one with the most confirmed cases.
   - The retro says for each case whether the role should have found it. Only those are evidence.
   - The proposal is one change in that role's file, picked by the user like any other.
   - Its `metric` is the role's `slip` number. **Better or worse is said only with 100 stories built before and 100 after the merge of the change.** Until then, or without a number, the next retro says `not enough cases`, never "did not help".

## Parts
| Part | One concern | Build items |
|---|---|---|
| E | Every role has a caller: proof and texts; the retro's file; the due line; test and doctor's note | 4 |
| F | The spec writer's caller and its trial | 1 |
| G | What slipped past, in the retro | 1 |

Order: E, F, G, before A to D. F takes the role file of part B along.

## Touches
**Files and callers**: new `scripts/story/roles-due.js`; `scripts/story/cli-status.js`; `scripts/story/retro.js`, `retro-lenses.js`, `retro-log.js`; `scripts/story/learn.js`, `learn-apply.js`, `facts.js` (`learn-tried`); `scripts/checks/doctor.js`; `bin/trickster.js` (at 260 lines: the call joins an existing line); `scripts/story/workflow-map-others.js`, `workflow-map-steps.js`; `scripts/lib/config-work.js` (`SHIPPED`) and `scripts/hooks/agent-slots.js` (3 at once) for `spec-writer`; `hooks/band/rows.mjs` (its icon)
**Texts**: `agents/` retro, prompt-reader, spec-writer; `skills/` retro, docs-check, ci-failure, feature-build, session-end, assess, `orchestrate/batch.md`; `rules/feature-spec.md`; new `docs/changes/1190-role-quality.md`
**Old tests**: `test/helpers/legacy-phase3-3.js` (the Sunday story), `test/helpers/learn.js`, `test/story/watch-and-learn.test.js`, `test/story/status.test.js`, `test/unit/agents-per-profile.test.js`, `test/unit/agent-effort.test.js`, `test/unit/budgets.test.js`, `test/docs/retro-intake-parity.test.js`
**Lanes**: story, unit, docs
**Build items**: 6
**Route**: risky, as the main spec
**In flight**: #1191 changes `doctor.js` and `bin/trickster.js`; #1198 adds its own note for a project's agents; #1174 rewrites the same texts, whoever merges second keeps the names; main spec, value 8, writes into `retro.js` too: G first

**Reuse**: the view's triage line, `readAgentRuns`, `readFacts`, `isOwner`, `picksHelped`, doctor's notes. New: one small file, because none knows when a role last ran.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| A story or a scheduled task for each reminder | a story waits unread in a long list; the scheduled-task story was dropped |
| Reviewers name the guilty role; late spec errors are noted | new data by hand; not now |

## Design probe
Uncovered: a clone whose git name is not `project.owner` gets no retro line.
General form: a part that nothing calls is reported.
Wins: the retro and the docs check happen; one weak role at a time gets better.
Cost: a few file reads for each view; one Sonnet run a week for two roles, one Haiku run a day.
Changeability: a new due role is one row; a new measure is one function.

## Rollout
- No config format change. In a clone with older records the line appears at once, in a new project after 7 days.

## Contract
| Item | Change |
|---|---|
| `trickster story status`, the session start | at most one more line |
| `trickster doctor` | at most one more `note:` |
| `trickster story retro due` | gone: the usage line, exit 1 |
| `trickster story learn` | prints a path, not the pack |
| `gathered.json` | grouped problems, `slipped` |

## Test plan
Journey roles-due (`test/story/roles-due.test.js`):
  1. Through the welcome hook, its `orchestrate` probe timed out → the retro line; no GitHub call
  2. No report for 8 days → the line; a report from today, another `user.name`, a young clone → none; no `project.owner` → the line
  3. A retro without a report an hour ago → the docs line instead; after 25 hours the retro line with its day; never two starts of a role a day
  4. Docs: no merge → none. Learn: off → none; each end of `story learn` (nothing new, no transcript, a pack never answered) → silent for a day, and the next run still reads the unanswered messages
Journey role-notes (`test/unit/role-notes.test.js`):
  1. A `step` or `due` role without a run → named in the one note; `some`, `request`, learn off → not; a young clone → none; torn rows and role `unknown` → left out; exit code 0
Rules (`test/unit/retro-slipped.test.js`): a CHANGES on the spec before `built` does not count; two verdicts of one role on one commit → the last; an archived story counts; 99 stories on one side → `not enough cases`, 100 on both → better or worse; 1,296 entries → 20 groups, and `close` still closes from the full list; base and live one branch → merges counted
Texts: `test/unit/workflow-map.test.js` (value 3, with today's three cases as fixtures); `test/docs/role-callers.test.js` (skill and role `retro` name the same steps; no text mentions `retro due`)
Test files: `test/story/roles-due.test.js`, `test/unit/role-notes.test.js`, `test/unit/retro-slipped.test.js`, `test/unit/workflow-map.test.js`, `test/docs/role-callers.test.js`

## Status
- 23-12: second draft, the critic's findings are in. Next: ready together with the main spec, whose value 8 changed with this one.
- Three questions, answered with the recommendation while the user was away: the retro line only on the owner's clone; `assess` stays the one named exception; late spec errors are not recorded now.
- Read only, not tried: a start of each of the three roles; whether a subagent may run `story retro report` and `page`; whether the reports behind the verdicts are still there.
- From the critic, not counted again: the corrected shares, 0 of 158 session starts, 538 KB and 1,296 entries, 113 merged PRs. "About 114 of 189" came with the job.
- 3,568 more rows of role `unknown` in `runs.jsonl` are no lost starts: none has an agent file, a story or tokens.

## Critique
Critic: spec-reviewer 23-12 at 818fc18e, 8 findings, all taken
- 1: the line moves into the view and reads files only; tested through the welcome hook → value 1.
- 2: one try a day, then the next due row; every end of `story learn` is a try → value 1.
- 3: problems grouped, the 20 most frequent; the zeros go to the proof step; the sentence about `Write` corrected → value 2, Why.
- 4: only verdicts after the first `built` count; shares corrected → value 5, What the records can show.
- 5: counts only; better or worse from 100 stories on both sides → values 5 and 6, Use cases.
- 6: the caller check is a test, doctor keeps one note → value 3.
- 7: `config-work.js` and `agent-slots.js` added, 3 at once → value 4, Touches.
- 8: `story learn` prints a path and the role reads the file; the main spec's value 8 keeps only cost → value 2, main spec.
