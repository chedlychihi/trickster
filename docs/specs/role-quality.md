<!-- template: spec v4 -->
# The roles that exist work, before any new one (#1190)

Feature: every shipped role has a starter, and specs have a role.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: a role that is broken and nobody notices, a reminder that never goes away.
Goal: the user, 23-12: "Yes, quality first".
Who: every user of trickster; the conversation that starts agents. Notifications: none new. Settings: none new.
Not included: cost per step, hand-over by size and what slipped past a role (a story of their own, after the release); any other new role; a project's own agents (#1198); a model or effort per role (#1101).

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

## Use cases
- Wants the weekly look back without asking → Spec value 1
- Wants the docs true after many merges → Spec value 1
- Meets a workflow gap → Spec value 5
- Wants to know that a role is dead → Spec value 3
- Has a spec written with the right tools and rules → Spec value 4
- Types `/trickster:` and wants to see only what they need → Spec value 6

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
   - **In each clone**, `trickster doctor` prints one note, exit code as today: `note: should run and did not in the last 14 days: docs-checker (due), retro (due)`.
   - The note covers roles of kind `step` and `due`, not `some` or `request`, nor learn when it is off, nor a retro on another clone. 14 days, or `state.retentionDays` when that is shorter; nothing in a clone whose first record is younger than 14 days.
   - The user agreed that doctor names a role nobody calls: **this note is how it does**. A missing caller is the same for every user, so the test stops it before it ships; doctor shows its effect, no runs.
4. **The spec writer gets its caller.** New `agents/spec-writer.md`, tools Read, Grep, Glob, Bash, PowerShell, Edit, Write, WebFetch. Drawings go to the `ux-reviewer`, wide searches to `explore-cheap`; the texts start no agent without a role any more. It replaces the general-purpose agents that write specs (about 114 of 189 starts).
   - Rule `feature-spec` and skill `feature-build` say: an agent that writes or changes a spec is `trickster:spec-writer`. The conversation may still write a small one itself.
   - Sonnet, medium effort, 3 at once. It gets the story, the branch and the user's answers. It ends with one commit, no push, no agreed mark, and its open questions with a recommendation.
   - Every claim names its file, or says "not tried".
   - **Trial before it ships** (**planted fault**): three briefs from finished stories, each with one false claim about the code. It must name at least two; else its text is improved and tried again.
   - One named exception to "no agent without a role": skill `assess`, whose two agents judge without our rules on purpose.
5. **Every workflow gap gets a place at once**: `gap-place.md`, values 1 to 6.
6. **A short menu, and skills that start by themselves**: `short-menu.md`, values 1 to 6.

## Parts
| Part | One concern | Build items |
|---|---|---|
| E | Every role has a caller: proof and texts; the retro's file; the due line; test and doctor's note | 4 |
| F | The spec writer: its role file, its caller, its trial | 1 |
| G | Every workflow gap gets a place at once: `gap-place.md` | 3 |
| H | Eight commands in the menu, the other skills start by themselves: `short-menu.md` | 3 |

Order: E, H, F, G.

## Touches
**Files and callers**: new `scripts/story/roles-due.js`; `scripts/story/cli-status.js`; scripts/story/retro.js, retro-lenses.js, `retro-log.js`; `scripts/story/learn.js`, `learn-apply.js`, `facts.js` (`learn-tried`); scripts/checks/doctor.js; `scripts/story/workflow-map-others.js`, `workflow-map-steps.js`; `scripts/lib/config-work.js` (`SHIPPED`) and `scripts/hooks/agent-slots.js` (3 at once) for `spec-writer`; `hooks/band/rows.mjs` (its icon); test/docs/phase4b-docs.test.js (also declared by #1273)
**Part G**: new `scripts/story/gap-place.js`; `scripts/story/cli-inbox.js`, `inbox.js`, `fact-lines.js`, cards.js, steps-plan.js, `next-start.js`, recap.js; `scripts/hooks/agents-entry.js`, agents-status.js; `agents/builder.md`, `agents/card-reviewer.md`; `rules/agent-reports.md`; `skills/orchestrate/list.md`; `docs/rules/team-playbook.md`
**Part H**: its own list in `short-menu.md`
**Texts**: agents: retro, prompt-reader, spec-writer; skills: retro, docs-check, ci-failure, feature-build, session-end, assess, `orchestrate/batch.md`; `rules/feature-spec.md`; new `docs/changes/1190-role-quality.md`
**Lanes**: story, unit, docs
**Gone or changed**: gone `story retro due` (E); changed `story learn` (E); changed `story idea --gap` (G); changed `story recap` (G); gone `module-review` (H); gone `windows-shell` (H)
**Build items**: 11
**Route**: risky (a role's tools, the slots)
**Old tests**:

| Test file | Do | What | Part |
|---|---|---|---|
| `test/helpers/legacy-phase3-3.js` | update | the Sunday story | E |
| `test/helpers/learn.js` | update | learn | E |
| `test/story/watch-and-learn.test.js` | update | learn | E |
| `test/story/status.test.js` | update | due line | E |
| `test/unit/agents-per-profile.test.js` | update | new role | F |
| `test/unit/agent-effort.test.js` | update | new role | F |
| test/unit/budgets.test.js | update | new role | F |
| `test/docs/retro-intake-parity.test.js` | update | retro | E |
| `test/helpers/recap.js` | keep | same output | G |
| `test/story/first-try-line.test.js` | keep | same recap call, a Gaps line only with gaps | G |
| `test/merge/next-step-merge.test.js` | keep | same output | G |
| `test/story/gap-place.test.js` | keep | new | G |
| `test/story/gap-place-reports.test.js` | keep | new | G |
| `test/unit/no-python.test.js` | update | names the rule | H |
| test/unit/workflow-map.test.js | update | the words | H |
| `test/docs/phase4b-docs.test.js` | update | its list | H |
| test/docs/phase4b-docs-targets.test.js | update | its list | H |
| `test/docs/switch-part-f.test.js` | update | assess | H |
| `test/docs/assess-skill.test.js` | update | one-sided form | H |

**Rules for the builder**: `role-quality-data.md`; it decides where the two differ.

**Reuse**: the view's `Line:` line, `readAgentRuns`, `readFacts`, `isOwner`, `picksHelped`, doctor's notes. New: one small file, because none knows when a role last ran.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| A story or a scheduled task for each reminder | a story waits unread in a long list; the scheduled-task story was dropped |

## Design probe
Uncovered: a clone whose git name is not `project.owner` gets no retro line.
General form: a part that nothing calls is reported.
Wins: the retro and the docs check happen; specs are written by one role with its rules.
Loop: the due line opens it, a run closes it, doctor's note shows a role that still does not run.
Cost: a few file reads for each view; one Sonnet run a week for two roles, one Haiku run a day.
Changeability: a new due role is one row.

## Rollout
- No config format change. In a clone with older records the line appears at once, in a new project after 7 days.

## Contract
| Item | Change |
|---|---|
| `trickster story status`, the session start | at most one more line |
| `trickster doctor` | at most one more `note:` |
| `trickster story retro due` | gone: the usage line, exit 1 |
| `trickster story learn` | prints a path, not the pack |
| `retros/to-read.json` | new, grouped problems |
| agent `spec-writer` | new |

## Test plan
Journey roles-due (`test/story/roles-due.test.js`):
  1. Through the welcome hook, its `orchestrate` probe timed out → the retro line; no GitHub call
  2. No report for 8 days → the line; a report from today, another `user.name`, a young clone → none; no `project.owner` → the line
  3. A retro without a report an hour ago → the docs line instead; after 25 hours the retro line with its day; never two starts of a role a day
  4. Docs: no merge → none. Learn: off → none; each end of `story learn` (nothing new, no transcript, a pack never answered) → silent for a day, and the next run still reads the unanswered messages
Journey role-notes (`test/unit/role-notes.test.js`):
  1. A `step` or `due` role without a run → named in the one note; `some`, `request`, learn off → not; a young clone → none; torn rows and role `unknown` → left out; exit code 0
Rules (`test/unit/retro-gather.test.js`): 1,296 entries → 20 groups, and `close` still closes from the full list; base and live one branch → merges counted
Texts: `test/unit/workflow-map.test.js` (value 3, with today's three cases as fixtures); `test/docs/role-callers.test.js` (skill and role `retro` name the same steps; no text mentions `retro due`)
Test files: `test/story/roles-due.test.js`, `test/unit/role-notes.test.js`, `test/unit/retro-gather.test.js`, `test/unit/workflow-map.test.js`, `test/docs/role-callers.test.js`

## Status
- 24-12: part H (`short-menu.md`) added after the user's "Yes, before release"; next: its critic, then its tests.
- 24-12: part G (`gap-place.md`) added; the user's yes in chat, 24-12: "Yes, build it".
- 23-12: critic's findings in. Cut for the friends release: parts A to D and G went to a story of their own with `lowest-cost.md`. Next: the yes, then the proof step of part E.
- 23-12: tests first: the branch's `Tests first:` commit, both parts, failing.
- Two questions, answered with the recommendation while the user was away: the retro line only on the owner's clone; `assess` stays the one named exception.
- Read only, not tried: a start of each of the three roles; whether a subagent may run `story retro report` and `page`; whether the reports behind the verdicts are still there.
- From the critic, not counted again: the corrected shares, 0 of 158 session starts, 538 KB and 1,296 entries, 113 merged PRs. "About 114 of 189" came with the job.
- 3,568 more rows of role `unknown` in `runs.jsonl` are no lost starts: none has an agent file, a story or tokens.

## Critique
Critic: spec-reviewer 23-12 at 818fc18e, 8 findings, all taken
- 1: the line moves into the view and reads files only; tested through the welcome hook → value 1.
- 2: one try a day, then the next due row; every end of `story learn` is a try → value 1.
- 3: problems grouped, the 20 most frequent; the zeros go to the proof step; the sentence about `Write` corrected → value 2, Why.
- 4: went with part G.
- 5: went with part G.
- 6: the caller check is a test, doctor keeps one note → value 3.
- 7: `config-work.js` and `agent-slots.js` added, 3 at once → value 4, Touches.
- 8: `story learn` prints a path and the role reads the file → value 2.
Critic, part G: spec-reviewer 24-12 at 3c687829, 8 findings, all taken
- G1: a story takes gaps only when a builder starts, and its brief names them → `gap-place.md` value 3.
- G2: nothing is added to a running or approved story → value 3.
- G3: `story put` and `story reopen` instead of new steps → value 3.
- G4: the hand-back keeps `gap:` lines in their own field → value 2.
- G5: no `scan`; only files named word for word → value 1.
- G6: the mark `gap?:` and `--ask` → value 4.
- G7: the simpler shape taken, with the fix round kept → value 3.
- G8: window, counts and files of the last line → value 5, Touches.
Critic, part H: spec-reviewer 24-12 at 845b574f, 7 findings, all taken → `short-menu.md`, Status
Owner: recommended answers, unattended 24-12, values ba783e3f, main c45075bbb
