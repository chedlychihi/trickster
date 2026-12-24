<!-- template: spec v4 -->
# Every playbook line lives where it is needed (#1298)

Feature: right home for a rule line
Goal: a correction lands where its readers are, and a full playbook offers a clean-up instead of growing for ever.
Who: everyone who corrects Claude; the main conversation; the owner who says yes to a clean-up.
Flow:
  1. The user corrects Claude → the line goes to its home (table below) in the same turn → `Playbook: <file> now says …`.
  2. A playbook is over the limit → session start and `trickster doctor` say so → a table of every line → the user's yes → the lines move.
Settings: `docs.sizes.rule` (KB, default 6) and `docs.growth: "off"` of the `work.default` profile (`scripts/lib/config-work.js`, `docsOf`). No new key.
Reuse: size and limit from `scripts/audit/doc-sizes.js:docSize` and `scripts/lib/config-work.js:docsOf`; the line beside `scripts/lib/playbooks.js:playbookStatus`; the split table of `skills/setup/SKILL.md`. New: one rule file, `rules/playbook-homes.md`.
Not included: see Alternatives and non-goals.

## Root cause

| Cause | Where |
| --- | --- |
| "a trap stops it; else one playbook line": everything no script catches lands in the playbook | `rules/playbook-loop.md`, "Lesson home" |
| No step sorts a playbook again | none: the split table of `skills/setup/SKILL.md` covers `CLAUDE.md` lines only |
| A playbook that grows line by line is never refused | `scripts/checks/doc-growth.js:sizeProblem`: only a change over 400 bytes |

## Homes (the content of `rules/playbook-homes.md`)

Sort order: the first row that fits.

| # | The line is | Home | Who reads it, when |
| --- | --- | --- | --- |
| 1 | old, said twice, or built in | deleted, the reason names what covers it | nobody needs it |
| 2 | a mistake a script can catch | a test or lint in a lane; in trickster's own repository also `rules/agent-traps.md`. The line goes only once the check is in and green | the check runs; no reader needed |
| 3 | a project fact or hard limit | `CLAUDE.md` (stays under 8 KB) | every session and agent, except Explore, Plan and web-fetch [1]; Codex by the job card |
| 4 | the owner's own way of working | owner playbook | the main conversation on the owner's clone only (`scripts/hooks/welcome.js`); no agent |
| 5 | how a screen looks | `docs/rules/taste.md` | builder and test-writer on a screen change, `ux-reviewer`, rule `screens` |
| 6 | for one job an own agent does | that agent's file, `.claude/agents/<name>.md` | that agent only |
| 7 | about one area of files | `.claude/rules/<area>.md` with `paths:` | Claude Code when a matching file is read, written or edited [2]; builder, test-writer and Codex by build item 3 |
| 8 | needed by every session | team playbook | the main conversation, builder, test-writer, Codex job. Not reviewers |

- A line that fits two rows: the first one that every reader who needs it still reads. In doubt it stays in the team playbook.
- A line lives in one place, never in two.
- A project's `traps.file` is never a home: no role reads it (only `scripts/lib/traps.js` and `scripts/checks/short-path.js` name it).
- An override of a core agent is never a home: it freezes a copy of the agent's text. A line against a core rule stays an override of that rule, as today.

Sources, read 24-12:

1. https://code.claude.com/docs/en/sub-agents: subagents load the whole `CLAUDE.md` hierarchy and project rules; Explore, Plan and web-fetch skip `CLAUDE.md`.
2. https://code.claude.com/docs/en/memory: a `paths:` rule loads on Read, Write, Edit or a shell read of one file, not on `sed -i`; "matching path-scoped rules still load" in subagents. A rules file without `paths:` loads at every start.
3. Same page: path rules of a sibling worktree load only for a session started there. trickster's default `.claude/worktrees` (`devEnv.worktreeRoot`) is inside the project: **not tried**. Hence build item 3.

## Build items

1. `rules/playbook-homes.md` (new, under 6 KB): the table above and the clean-up steps (Spec values 4-9).
2. One table only: `rules/playbook-loop.md` "Lesson home" and "The lesson goes where agents read it" point at `rule:playbook-homes`; the table in `skills/setup/SKILL.md` is replaced by a pointer to it.
3. Area rules reach the builders: one line in `agents/builder.md`, `agents/test-writer.md` and `skills/orchestrate/job-card.md` (Codex): "Read each `.claude/rules/*.md` whose `paths:` match a file of the card."
4. The full-playbook line: one function in `scripts/lib/playbooks.js`, printed by `scripts/hooks/welcome.js` and `scripts/checks/doctor.js`.

## Use cases

- A user wants a correction to stick when they say it → Spec value 1
- A user with a full playbook wants it sorted without losing a rule → Spec value 4
- A teammate wants to see which shared rules move before they move → Spec value 7
- A builder wants an area's rule when it works on that area → Spec value 3
- A user who wants everything to stay wants the line gone → Spec value 10

## User journeys

First and daily:
- 1. A correction 2. the line lands in its home 3. Claude names the file → test: homes
- 1. Session start names a full playbook 2. the table 3. yes 4. lines move in one commit → test: full
Failure and recovery: 1. a clean-up stops half way 2. the next run reads the files and finishes → test: homes
Another person or machine: 1. a teammate sees the team playbook's line and the moves in the PR; never the owner playbook's line → test: full
Leaving and off: 1. `docs.growth: "off"` 2. no line → test: full

## Parts

| Part | One concern | Build items |
| --- | --- | --- |
| A | Right home, at once and at clean-up | 4 |

## Spec values

The user's answer (note on #1298): written things in the playbook go to their corresponding spot.

1. A new correction goes to its place at once. A lesson from a fix still gets the owner's yes for its home.
2. Homes: a script can catch it = check or trap and the line goes; one kind of job = that agent's rules; one area = a rule file read only when its files are touched; look of a screen = look rules; project fact or hard limit = `CLAUDE.md`; own way of working = owner playbook; every session needs it = team playbook; old, double or built in = deleted with the reason.
3. An area file names `paths:` that match at least one tracked file (`git ls-files` shows one).
4. A playbook that is too full offers a clean-up: a table of every line and its new place. Nothing moves without a yes. Code never changes a playbook.
5. The table's columns: number, line (quoted), new place, who reads it there, why.
6. One question: move all (Recommended), all but the numbers the user names, or nothing.
7. The clean-up is made on a branch, one commit, one PR in a shared project. A row that moves a team line to the owner playbook says "only the owner reads it then".
8. Each line is written to its new home before it leaves the playbook. A refused write leaves it where it is. A later run deletes a line found in both.
9. A playbook in prose: one row per rule sentence or bullet; its explanation goes with it. No text leaves without a row.
10. Full = over `docs.sizes.rule` KB. The line returns each session until the file is under it; a team that wants to keep all raises that number.
11. Unattended (night run or Away): no table, no question, nothing moves. A correction still goes to its place.
12. The main conversation reads the playbook and makes the table itself; no agent.

## Touches

**Files and callers**:

| File | Change | Callers |
| --- | --- | --- |
| `rules/playbook-homes.md` | new | `trickster rule rule:playbook-homes` |
| `rules/playbook-loop.md` | two sentences point at the new rule | `skills/orchestrate/SKILL.md`, `rules/story-writing.md` (unchanged) |
| `skills/setup/SKILL.md` | table replaced by a pointer | setup; `skills/update/SKILL.md` already sends corrections to `playbook-loop` |
| `agents/builder.md`, `agents/test-writer.md`, `skills/orchestrate/job-card.md` | one line each | builder, test-writer, Codex card |
| `scripts/lib/playbooks.js` | new `fullPlaybooks(root, config)` | welcome, doctor |
| `scripts/hooks/welcome.js` | prints its lines | hook SessionStart |
| `scripts/checks/doctor.js` | `playbookNotes` adds them | `trickster doctor` |

**Gone or changed**: none: the setup table and two sentences change, no code or command goes.

**Old tests**:

| Test file | Do | What, or into which test | Part |
| --- | --- | --- | --- |
| `test/unit/root-cause-first.test.js` | update | "lesson home" and "the lesson goes where agents read it" assert the pointer to `playbook-homes` | A |

**Lanes**: docs, and those the changed scripts select (not tried).

**Build items**: 4

**In flight**: this story starts after both are merged.

- #689 (PR 658) changes `rules/playbook-loop.md`, `docs/rules/team-playbook.md`, `agents/builder.md`, `agents/test-writer.md`, orchestrate skill files.
- #1186 (PR 657) changes `agents/builder.md`, `agents/test-writer.md`.

Border: #982 (on hold) brings a finding's lesson to the next job on those files; this story only places a rule line.

## Alternatives and non-goals

| Angle | Verdict |
| --- | --- |
| Better text with the table of homes only | lost: nothing ever opens a clean-up |
| Text plus a measured line at session start and in doctor | **picked**: the limit and the measure exist; a few lines of code |
| A new command that sorts the lines | lost: sorting is judgement, not a script; most new code |

Left out:

- A new command, a new knob, and any code that edits a playbook.
- A change to `doc-growth` or `doctor --audit` refusals.
- Delivery by job kind to trickster's own agents (see Open questions, and #982).
- Making a project's `traps.file` read.
- Sorting this repository's playbook: a use of the feature after merge, with the owner's yes.

## Design probe

Uncovered: a line moved into `.claude/` may stop on a permission prompt (not tried) → Spec value 8. Reviewers do not read the team playbook today → Not included.
General form: one table of homes for corrections, setup and clean-up; #982 can reuse its area row.
Wins: corrections stop piling up at once; a playbook every session reads gets shorter.
Cost: one line per full playbook per session; one question per clean-up; no CI time added.
Changeability: a new home is one row of `rules/playbook-homes.md`.
Loop: opened by the size line; closed when the file is under the limit; the next session start notices.

## Rollout

- Pin window: no config or state change; no migration.
- Undo: revert the PR; a clean-up is undone by reverting its own commit.
- `docs/specs/playbooks.md` Spec value 6 (stays / team / owner) is replaced by this table; the build adds `docs/changes/1298-right-home.md`.
- This repository's team playbook is 8.3 KB: the line shows at once.

## Contract

| Kind | Text |
| --- | --- |
| added, session start | `Team playbook is full (<n> KB, limit <m> KB): <file>: offer the clean-up (trickster rule rule:playbook-homes); nothing moves without a yes` (`Owner playbook …` on the owner's clone only) |
| added, doctor | the same text as a `note:` line |
| added, rule | `rule:playbook-homes` |

## Test plan

Journey full (`test/install/playbooks-full.test.js`):
  1. A project's team playbook is over the limit → session start and doctor print the line with both sizes.
  2. Refused: not the owner's clone → no owner playbook line.
  3. Race: none: read only.
  4. Cleanup: the file is shortened, or `docs.growth` is `off` → no line. No file is changed by either command.

Journey homes (`test/docs/playbook-homes.test.js`):
  1. Rule `playbook-homes` holds the eight homes, the sort order, "write before remove", "nothing without a yes" and "unattended: nothing moves".
  2. `playbook-loop` and skill `setup` point at it and hold no second table.
  3. Builder, test-writer and the Codex card line name `.claude/rules` with `paths:`.

Rules (unit tests): `fullPlaybooks`: at the limit, over it, missing file, refused path, own `sizes.rule`, CRLF counted as LF.

One real run before done: the clean-up on this repository's team playbook up to the table; and whether a builder in a `.claude/worktrees` worktree gets a `paths:` rule.

Test files: `test/install/playbooks-full.test.js`, `test/docs/playbook-homes.test.js`, `test/unit/root-cause-first.test.js`

## Open questions

1. "One kind of job = that agent's rules": trickster's own builder or reviewers have no project file that leaves their text updatable. **Recommended:** an own agent gets the line in its file; for trickster's agents it stays in the team playbook, and #982 brings delivery by job.
2. When is a playbook too full? **Recommended:** the existing rule-file limit `docs.sizes.rule` (6 KB); no new setting. It is committed, so changing it takes a PR.
3. A project's collected traps are read by nobody today. **Recommended:** never move a line there, and note the gap on #982 rather than widen this story.

## Status

Draft, 24-12: not critiqued, not agreed. Next: critic, then the questions above.
