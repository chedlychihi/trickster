<!-- template: spec v4 -->
# Every playbook line lives where it is needed (#1298)

Feature: right home for a rule line
Goal: a correction lands where its readers are, and a full playbook offers a clean-up instead of growing for ever.
Who: everyone who corrects Claude; the main conversation; the owner who says yes to a clean-up.
Flow:
  1. The user corrects Claude → the line goes to its home (table below) in the same turn → `Playbook: <file> now says …`.
  2. A playbook is full → session start and `trickster doctor` say so → a table of every line → the user's yes → the lines move.
Settings: `docs.sizes.rule` (KB, default 6) and `docs.growth: "off"` of the `work.default` profile (`scripts/lib/config-work.js`, `docsOf`). No new key.
Reuse: size and limit from `scripts/audit/doc-sizes.js:docSize` and `scripts/lib/config-work.js:docsOf`; the line beside `scripts/lib/playbooks.js:playbookStatus`; the split table of `skills/setup/SKILL.md`. `scripts/lib/switches.js:nightOn` for unattended. New: one rule file, `rules/playbook-homes.md`.
Not included: see Alternatives and non-goals.

## Root cause

| Cause | Where |
| --- | --- |
| "a trap stops it; else one playbook line": everything no script catches lands in the playbook | rules/playbook-loop.md, "Lesson home" |
| No step sorts a playbook again | none: the split table of `skills/setup/SKILL.md` covers `CLAUDE.md` lines only |
| A playbook that grows line by line is never refused | `scripts/checks/doc-growth.js:sizeProblem`: only a change over 400 bytes |

## Homes (the content of `rules/playbook-homes.md`)

Sort order: the first row that fits.

| # | The line is | Home | Who reads it, when |
| --- | --- | --- | --- |
| 1 | old, said twice, or built in | deleted, the reason names what covers it | nobody needs it |
| 2 | a mistake a script can catch | a test or lint in a lane; in trickster's own repository also `rules/agent-traps.md`. The line goes only once the check is merged | the check runs; no reader needed |
| 3 | a project fact or hard limit | `CLAUDE.md` (stays under 8 KB) | every session and agent, except Explore, Plan and web-fetch [1]; Codex by the job card |
| 4 | the owner's own way of working, `project.owner` set and the owner's yes (else it stays) | owner playbook | the main conversation on the owner's clone only (`scripts/hooks/welcome.js`); no agent |
| 5 | how a screen looks | `docs/rules/taste.md` | builder and test-writer on a screen change, `ux-reviewer`, rule `screens` |
| 6 | for one job an own agent does | that agent's file, `.claude/agents/<name>.md` | that agent only |
| 7 | matters only while changing one area's files; a line also needed to plan, draw or brief is row 8 | `.claude/rules/<area>.md` with `paths:` | Claude Code when a matching file is read, written or edited [2]; builder, test-writer, reviewer, fixer and Codex by build item 3 |
| 8 | needed by every session, or to plan, draw or brief (the architecture of the project's work) | team playbook | the main conversation, builder, test-writer, Codex job. Not reviewers |

- A line that fits two rows: the first one that every reader who needs it still reads. In doubt it stays in the team playbook.
- A line lives in one place, never in two.
- A project's `traps.file` is never a home: no role reads it (only `scripts/lib/traps.js` and `scripts/checks/short-path.js` name it).
- An override of a core agent is never a home: it freezes a copy of the agent's text. A line against a core rule stays an override of that rule, as today.

Sources, read 24-12:

1. https://code.claude.com/docs/en/sub-agents: subagents load the whole `CLAUDE.md` hierarchy and project rules; Explore, Plan and web-fetch skip `CLAUDE.md`.
2. https://code.claude.com/docs/en/memory: a `paths:` rule loads on Read, Write, Edit or a shell read of one file, not on `sed -i`; "matching path-scoped rules still load" in subagents. A rules file without `paths:` loads at every start.
3. Same page: path rules of a sibling worktree load only for a session started there. trickster's default `.claude/worktrees` (`devEnv.worktreeRoot`) is inside the project: **not tried**. Hence build item 3.

## Build items

1. `rules/playbook-homes.md` (new, under 6 KB): the table above and the clean-up steps (Spec values 4-12).
2. One table only: lines 6-8, 12, 20, 23, 24, 26, 27 and 35-38 of rules/playbook-loop.md agree with it and point at it; line 27 names the table instead of `trickster traps add` for a project. `skills/setup/SKILL.md` and `skills/update/SKILL.md` drop their own tables and point at it. `scripts/hooks/guided-collab.js` says "put the line in its home (rule playbook-homes)".
3. Area rules reach the agents: "Read each `.claude/rules/*.md` whose `paths:` match a file of the job" in agents/builder.md, test-writer.md, `card-reviewer.md`, `ci-fixer.md` and skills/orchestrate/job-card.md. In `builder.md` and `job-card.md` it is an exception to "other docs only when the card names them".
4. The full-playbook line: one function in `scripts/lib/playbooks.js`, printed by `scripts/hooks/welcome.js` and `scripts/checks/doctor.js`.
5. `scripts/checks/doc-growth.js` `homesOf` always accepts `.claude/rules` and `.claude/agents`, also when `docs.homes` is set. Nothing else in that check changes.

## Use cases

- A user wants a correction to stick when they say it → Spec value 1
- A user with a full playbook wants it sorted without losing a rule → Spec value 4
- A teammate wants to see which shared rules move before they move → Spec value 7
- A builder wants an area's rule when it works on that area → Spec value 3
- A user who wants everything to stay wants the line gone → Spec value 10
- A project with `docs.homes` wants an area or agent file accepted → Spec value 3

## User journeys

First and daily:
- 1. A correction 2. the line lands in its home, a new `.claude` file too 3. Claude names the file → test: homes
- 1. Session start names a full playbook 2. the table 3. yes 4. lines move in one commit → test: full
Failure and recovery: 1. a clean-up stops half way 2. the next run reads the files and finishes → test: homes
Another person or machine: 1. a teammate sees the team playbook's line and the moves in the PR; never the owner playbook's line → test: full
Leaving and off: 1. `docs.growth: "off"` 2. no line → test: full

## Parts

| Part | One concern | Build items |
| --- | --- | --- |
| A | Right home: the table, its readers, the known places (build items 1, 2, 3, 5) | 4 |
| B | A full playbook offers its clean-up (build item 4) | 1 |

## Spec values

The user's answer (note on #1298): written things in the playbook go to their corresponding spot.

1. A new correction goes to its place at once. A lesson from a fix still gets the owner's yes for its home.
2. Homes: a script can catch it = check or trap and the line goes; one kind of job = that agent's rules; one area = a rule file read only when its files are touched; look of a screen = look rules; project fact or hard limit = `CLAUDE.md`; own way of working = owner playbook; every session needs it = team playbook; old, double or built in = deleted with the reason.
3. An area file names `paths:` that match at least one tracked file (`git ls-files` shows one). `.claude/rules` and `.claude/agents` are always known doc places.
4. A full playbook offers a clean-up. Nothing moves without a yes. Code never changes a playbook.
5. The full numbered table (line quoted, new place, who reads it there, why) is a file sent to the user. The chat shows one row per home with its count, and the doubtful lines.
6. One question: move all (Recommended), all but the numbers the user names, or keep all.
7. The clean-up is made on the one branch `docs/playbook-sort`, one commit, one PR in a shared project. When the branch or its PR exists, it is named and no second one starts. A row that moves a team line to the owner playbook says "only the owner reads it then".
8. The yes files one story for all lines a script can catch; they stay in the playbook until it merges.
9. Each line is written to its new home before it leaves the playbook. A refused write leaves it where it is. A later run deletes a line found in both.
10. A playbook in prose: one row per rule sentence or bullet; its explanation goes with it. No text leaves without a row.
11. A finished clean-up or a "keep all" leaves `<!-- sorted <date>: <n> KB -->` in the playbook, written by Claude in the same commit. Full = over `docs.sizes.rule` KB and, with that comment, more than 1 KB over its size. No session line after a compact or when unattended.
12. Unattended (night run or Away): no table, no question, nothing moves. A correction still goes to its place.
13. The main conversation reads the playbook and makes the table itself; no agent.

## Touches

**Files and callers**:

| File | Change | Callers |
| --- | --- | --- |
| `rules/playbook-homes.md` | new | `trickster rule rule:playbook-homes` |
| rules/playbook-loop.md | the lines of build item 2 | `skills/orchestrate/SKILL.md`, `rules/story-writing.md` (unchanged) |
| `skills/setup/SKILL.md`, `skills/update/SKILL.md` | own table replaced by a pointer | setup, update |
| `scripts/hooks/guided-collab.js` | the correction reminder's words | hook UserPromptSubmit |
| `scripts/checks/doc-growth.js` | `homesOf` | `docGrowth` in the same file |
| agents/builder.md, test-writer.md, `card-reviewer.md`, `ci-fixer.md`, skills/orchestrate/job-card.md | one line each | those agents, Codex card |
| `scripts/lib/playbooks.js` | new `fullPlaybooks(root, config)` | welcome, doctor |
| `scripts/hooks/welcome.js` | prints its lines | hook SessionStart |
| `scripts/checks/doctor.js` | `playbookNotes` adds them | `trickster doctor` |

**Gone or changed**: changed `Owner correction? In this turn fix the playbook line it ran on` (A); gone `| stays | CLAUDE.md | Project facts and hard rules |` (A)

**Old tests**:

| Test file | Do | What, or into which test | Part |
| --- | --- | --- | --- |
| `test/unit/root-cause-first.test.js` | update | "lesson home" and "the lesson goes where agents read it" assert the pointer to `playbook-homes` | A |
| `test/install/setup-sweep.test.js` | update | line 246, the architecture row: read from `playbook-homes` | A |
| `test/install/playbooks.test.js` | update | the setup and update table tests (also line 183) and the CLAUDE.md sentence follow the one table | A |
| `test/unit/retro-intake-hooks.test.js` | update | line 79: the reminder's new words | A |
| `test/unit/doc-growth.test.js` | update | one new test: with `docs.homes` set, a new `.claude/rules` and `.claude/agents` file pass | A |

**Lanes**: docs, and those the changed scripts select (not tried).

**Build items**: 5

**In flight**: this story starts after both are merged. Files they hold stand without marks until then.

- #689 (PR 658) changes rules/playbook-loop.md, docs/rules/team-playbook.md, agents/builder.md, agents/test-writer.md, orchestrate skill files.
- #1186 (PR 657) changes agents/builder.md, agents/test-writer.md.

Border: #982 (on hold) brings a finding's lesson to the next job on those files; this story only places a rule line.

## Alternatives and non-goals

| Angle | Verdict |
| --- | --- |
| Better text with the table of homes only | lost: nothing ever opens a clean-up |
| Text plus a measured line at session start and in doctor | **picked**: the limit and the measure exist; a few lines of code |
| A new command that sorts the lines | lost: sorting is judgement, not a script; most new code |

Left out:

- A new command, a new knob, and any code that edits a playbook.
- Any other change to `doc-growth`, and any to `doctor --audit` refusals.
- Delivery by job kind to trickster's own agents (#982).
- Making a project's `traps.file` read.
- Sorting this repository's playbook: a use of the feature after merge, with the owner's yes.

## Design probe

Uncovered: a line moved into `.claude/` may stop on a permission prompt (not tried) → Spec value 8. Reviewers do not read the team playbook today → area lines reach the card reviewer by build item 3.
General form: one table of homes for corrections, setup and clean-up; #982 can reuse its area row.
Wins: corrections stop piling up at once; a playbook every session reads gets shorter.
Cost: one line per full playbook per session; one question per clean-up; no CI time added.
Changeability: a new home is one row of `rules/playbook-homes.md`.
Loop: opened by the size line; closed by the sorted comment or a file under the limit; the next session start notices.

## Rollout

- Pin window: no config or state change; no migration.
- Undo: revert the PR; a clean-up is undone by reverting its own commit.
- `docs/specs/playbooks.md` Spec value 6 (stays / team / owner) is replaced by this table; the build adds `docs/changes/1298-right-home.md`.
- This repository's team playbook is 8.3 KB: the line shows at once.

## Contract

| Kind | Text |
| --- | --- |
| added, session start | `Team playbook is full (<n> KB, limit <m> KB): <file>: offer the clean-up (trickster rule rule:playbook-homes); nothing moves without a yes` (`Owner playbook …` on the owner's clone only) |
| changed, correction reminder | `put the line in its home (rule playbook-homes)`; `Playbook: <file> now says …` stays |
| added, doctor | the same text as a `note:` line |
| added, rule | `rule:playbook-homes` |
| added, playbook | `<!-- sorted <date>: <n> KB -->` |

## Test plan

Journey full (`test/install/playbooks-full.test.js`):
  1. A project's team playbook is over the limit → session start and doctor print the line with both sizes.
  2. Refused: not the owner's clone → no owner playbook line.
  3. Race: none: read only.
  4. Cleanup: the file is shortened, holds the sorted comment within 1 KB, or `docs.growth` is `off` → no line. No file is changed by either command.
  5. After a compact, in Away or a night run → no session line.

Journey homes (`test/docs/playbook-homes.test.js`):
  1. Rule `playbook-homes` holds the eight homes, the sort order, "write before remove", "nothing without a yes", the sorted comment, the branch and "unattended: nothing moves".
  2. `playbook-loop`, skills `setup` and `update` and the reminder point at it and hold no second table.
  3. The five texts of build item 3 name `.claude/rules` with `paths:`.
  4. A branch adds `.claude/rules/<area>.md` with `docs.homes` set → the check passes (`test/unit/doc-growth.test.js`).

Rules (unit tests): `fullPlaybooks`: at the limit, over it, sorted comment at and over 1 KB, missing file, refused path, own `sizes.rule`, CRLF counted as LF.

One real run before done: the clean-up on this repository's team playbook up to the table; and whether a builder in a `.claude/worktrees` worktree gets a `paths:` rule.

Test files: `test/install/playbooks-full.test.js`, `test/docs/playbook-homes.test.js`, `test/unit/root-cause-first.test.js`, `test/unit/doc-growth.test.js`, `test/install/setup-sweep.test.js`, `test/install/playbooks.test.js`, `test/unit/retro-intake-hooks.test.js`

## Open questions

None. The coordinator took the three recommendations (own agents' lines in their file, trickster's agents' lines in the team playbook until #982; the 6 KB limit; collected traps never a home); the user has not confirmed them.

## Status

Draft, 24-12: critiqued at d3e34b6f, all findings written in; not agreed. Next: the user's Q&A.

## Critique

Critic: spec-reviewer 24-12 at d3e34b6f, 8 findings

- `homesOf` must accept `.claude/rules` and `.claude/agents` → taken, build item 5, Spec value 3.
- Area row too wide, and agents would not read it → taken, homes row 7, build item 3.
- The full line never ends → taken, Spec value 11.
- Script-caught lines had no path; `traps add` for a project → taken, Spec value 8, build item 2.
- Second tables, stale sentences and missed old tests → taken, build item 2, homes row 8, Old tests.
- A full table does not fit the chat → taken, Spec value 5.
- Owner playbook without an owner → taken, homes row 4.
- A second clean-up beside an open one → taken, Spec value 7.
Owner: agreed 24-12, values 912fa5a4, main 7dbc0b448
