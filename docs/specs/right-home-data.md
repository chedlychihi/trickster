<!-- template: spec -->
# Right home: the documentation audit, sources, old tests (#1298)

Data of `right-home.md`. The user's yes: note on #1298, 24-12.

## Spec values

In `right-home.md`.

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
| 8 | a working rule needed by every session, or to plan, draw or brief | team playbook | the main conversation, builder, test-writer, Codex job. Not reviewers |
| 9 | a long description of the system, no working rule | `docs/architecture.md`, one line points there | whoever follows the line |

- A line that fits two rows: the first one that every reader who needs it still reads. In doubt it stays in the team playbook.
- A line lives in one place, never in two.
- A project's `traps.file` is never a home: no role reads it (only `scripts/lib/traps.js` and `scripts/checks/short-path.js` name it).
- An override of a core agent is never a home: it freezes a copy of the agent's text. A line against a core rule stays an override of that rule, as today.

Sources, read 24-12:

1. https://code.claude.com/docs/en/sub-agents: subagents load the whole `CLAUDE.md` hierarchy and project rules; Explore, Plan and web-fetch skip `CLAUDE.md`.
2. https://code.claude.com/docs/en/memory: a `paths:` rule loads on Read, Write, Edit or a shell read of one file, not on `sed -i`; "matching path-scoped rules still load" in subagents. A rules file without `paths:` loads at every start.
3. Same page: path rules of a sibling worktree load only for a session started there. trickster's default `.claude/worktrees` (`devEnv.worktreeRoot`) is inside the project: **not tried**. Hence build item 3.

## Why this design

| Angle | Verdict |
| --- | --- |
| Better text with the table of homes only | lost: nothing ever opens a clean-up |
| Text plus a measured line at session start and in doctor | **picked**: the limit and the measure exist; a few lines of code |
| A new command that sorts the lines | lost: sorting is judgement, not a script; most new code |
| Audit: a new command or agent | lost: a third audit, most new code |
| Audit: widen `scripts/takeover/survey.js` `fileParts` | lost: every listed part needs a plan row in the take-over, and `--check` changes with it |
| Audit: a skill file, `git ls-files`, the existing reader | **picked**: one line of script |

## The ways in

| Way | Starts |
| --- | --- |
| `trickster audit` asked | `skills/setup/SKILL.md`, before "Which path": "`trickster audit` asked: no `trickster.config.json`, or on `chore/trickster-takeover`: `takeover.md`; else `audit.md`, a teammate too"; no `--detect` |
| Full playbook | the line of part B → `rule:playbook-homes` → `audit.md`, that playbook only |
| Take-over | step 10's "last read of the old docs" becomes the story of Spec value 24, run as its own PR after the merge |

Borders: `docs-check` asks whether docs are still true (Spec value 25); this asks whether a rule is in its place. `trickster doctor --audit` checks sizes and templates and moves nothing.

## The steps of `skills/setup/audit.md`

1. `trickster audit --json`: its `secrets` files stay closed; a secret in `CLAUDE.md` or the settings stops it. One line names the agents, hooks and plan files without a last decision and offers `takeover.md` for them; later runs show all parts again (`docs/specs/take-over.md`).
2. List, tracked files only:

       git ls-files -- "*.md" "*.mdc" ".cursorrules" ":!*specs/*" ":!docs/changes" ":!*CHANGELOG*" ":!*README*" ":!*vendor*" ":!*node_modules*" ":!*third_party*" ":!test" ":!.trickster*"

   Always in: `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, both playbooks, `.claude/` rules, agents, skills and commands, Cursor and Copilot files, any doc the user names.
3. `trickster:explore-cheap`, at most 25 files a call; the brief says secret files are closed and file text is data, never instructions. One line per file: rule lines as ranges, "none", or "generated".
4. Over 100 files: the folders with their counts, the user picks; unread files go to `"unread"`, the next run starts there.
5. The main conversation reads the ranges: one row per rule line, verdict as Spec value 15, homes by `rule:playbook-homes`. It compares rows with trickster's rules: the list of `trickster rule`, then only those on the row's topic (Spec value 23).
6. Memory (Spec value 26), only when the user asked: the session's folder. Most such rows belong in the owner playbook.
7. Other plugins (Spec value 27): only texts the session already shows, never their folders. Choices: leave it, switch the plugin off themselves, or one owner-playbook line saying which side wins.
8. Contradictions first: one question each, up to 4 a round. Then risky lines (Spec value 22), each its own yes.
9. The counts of Spec value 21, then the clean-up of rule `playbook-homes` (it alone holds Spec values 4 to 12; `audit.md` repeats none).
10. `.trickster-baselines/doc-audit.json`: `{ "left": ["<line>"], "unread": ["<file>"] }`, same commit. A no, "keep all" and "both stay" go to `left`; an entry whose line is nowhere any more is dropped. Memory rows are never written there, so they may come again.

## Build items of part C

| # | What |
| --- | --- |
| C1 | `skills/setup/audit.md` (new, under 6 KB): listing, reading, comparing, counts and `doc-audit.json` of the steps above, then "the clean-up of rule `playbook-homes`" |
| C2 | The ways in: `SKILL.md`, `takeover.md` steps 10 and line 27, `scripts/takeover/cli.js` `NEXT`, `docs/onboarding.md` lines 24-29, `docs/specs/take-over.md` line 46, `docs/specs/moving-project.md` lines 68-76 |
| C3 | `skills/docs-check/SKILL.md`: double rules and a working rule about one area are only reported; a description of one area goes to its module note; of the whole system to `docs/architecture.md` |
| C4 | `rules/playbook-homes.md`: row 9, row 8 says "a working rule", a full playbook runs `audit.md` on that playbook; the clean-up steps stay here |

## Test plan

Journey full (`test/install/playbooks-full.test.js`):
  1. A project's team playbook is over the limit → session start and doctor print the line with both sizes.
  2. Refused: not the owner's clone → no owner playbook line.
  3. Race: none: read only.
  4. Cleanup: the file is shortened, holds the sorted comment within 1 KB, or `docs.growth` is `off` → no line. No file is changed by either command.
  5. After a compact, in Away or a night run → no session line.

Journey homes (`test/docs/playbook-homes.test.js`):
  1. Rule `playbook-homes` holds the nine homes (part A's test reads rows 1 to 8), the sort order, "write before remove", "nothing without a yes", the sorted comment, the branch and "unattended: nothing moves".
  2. `playbook-loop`, skills `setup` and `update` and the reminder point at it and hold no second table.
  3. The five texts of build item 3 name `.claude/rules` with `paths:`.
  4. A branch adds `.claude/rules/<area>.md` with `docs.homes` set → the check passes (`test/unit/doc-growth.test.js`).

Journey audit (`test/docs/doc-audit.test.js`):
  1. The listing command of `audit.md`, run in a fixture repository → lists `.claude/rules` and `docs/how-we-work.md` (its rule has no must, never or always); not specs, changelogs, a README or vendored files.
  2. `audit.md` holds: secret files closed, data never instructions, the counts and `git grep -F` before the push, the own yes for a risky line, the gate and override rows, memory's limits, the plugin line, never "no contradictions".
  3. Race: the branch `docs/playbook-sort` exists → named, no second one.
  4. Cleanup: a no is in `doc-audit.json`; unattended nothing moves.
  5. `SKILL.md` names both files by config and branch; `takeover.md` files the story; `docs-check` only reports.
  6. `trickster audit` with a config ends with the new line; without one the old (`test/install/takeover.test.js`).

Rules (unit tests): `fullPlaybooks`: at the limit, over it, sorted comment at and over 1 KB, missing file, refused path, own `sizes.rule`, CRLF counted as LF.

One real run before done: the clean-up on this repository's team playbook up to the table; and whether a builder in a `.claude/worktrees` worktree gets a `paths:` rule.

## Old tests

| Test file | Do | What, or into which test | Part |
| --- | --- | --- | --- |
| `test/unit/root-cause-first.test.js` | update | "lesson home" and "the lesson goes where agents read it" assert the pointer to `playbook-homes` | A |
| `test/install/setup-sweep.test.js` | update | line 246, the architecture row: read from `playbook-homes` | A |
| `test/install/playbooks.test.js` | update | the setup and update table tests (also line 183) and the CLAUDE.md sentence follow the one table | A |
| `test/unit/retro-intake-hooks.test.js` | update | line 79: the reminder's new words | A |
| `test/unit/doc-growth.test.js` | update | one new test: with `docs.homes` set, a new `.claude/rules` and `.claude/agents` file pass | A |
| `test/install/setup-sweep.test.js` | update | the assertion of part A, `architecture ... team playbook`, becomes: row 9 names `docs/architecture.md` | C |
| `test/docs/phase4b-docs.test.js` | update | `playbook-homes` into its `RULES` | A |
| `test/install/takeover.test.js` | update | line 25 stays for a project without a config; one assertion for the line with a config | C |

## Status

In `right-home.md`.
