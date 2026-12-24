<!-- template: spec -->
# Right home: the documentation audit, sources, old tests (#1298)

Data of `right-home.md`. The user's yes: note on #1298, 24-12.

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
| A new audit command or agent | lost: a third audit, most new code |
| Widen `scripts/takeover/survey.js` `fileParts` to list docs | lost: every listed part needs a plan row in the take-over, and `--check` changes with it |
| Text only: a skill file, `git grep` for candidates, the existing reader | **picked**: no script changes |

## The three ways in

| Way | Starts |
| --- | --- |
| `trickster audit` asked | skill `setup`: `setup --detect` says `configured: true` → `audit.md`; else `takeover.md`. On `chore/trickster-takeover` the take-over goes on |
| Full playbook | the line of part B → `rule:playbook-homes` → `audit.md` |
| Take-over | `takeover.md` step 10's "last read of the old docs" is this clean-up, run after the merge (no second one beside it) |

Borders: `docs-check` asks whether docs are still true; this asks whether a rule is in its place. `trickster doctor --audit` checks sizes and templates by script and moves nothing.

## The steps of `skills/setup/audit.md`

1. `trickster audit --json`: its `secrets` files stay closed; a secret in `CLAUDE.md` or the settings stops it, as in the take-over.
2. Candidates, tracked files only:

       git grep -I -i -c -E "\b(must|never|always|should|do not|don't)\b" -- "*.md" "*.mdc" ".cursorrules" ":!*specs/*" ":!docs/changes" ":!*CHANGELOG*" ":!*README*" ":!*vendor*" ":!*node_modules*" ":!*third_party*" ":!test" ":!.trickster*"

   Always added: `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, both playbooks, `.claude/` rules, agents and skills, Cursor and Copilot files, and any doc the user names (a doc in another language has no signs).
3. `trickster:explore-cheap`, at most 25 files a call, secret files named as closed. One line per file: rule lines as ranges, or "none", or "generated". Its report holds 30 lines, so it quotes nothing.
4. 300 docs: the script reads them all, only candidates reach the reader. Over 100 candidates the count is said first and the user picks all, or the 100 with most hits; the rest is named and offered next time.
5. The main conversation reads the named ranges and makes one row per rule line, verdict as Spec value 15, homes by `rule:playbook-homes`.
6. Contradictions first: one question each, up to 4 a round. A line against a safety gate goes.
7. Then the table, the question and the branch as Spec values 5 to 9 and 11.
8. Left-out rows go to `.trickster-baselines/doc-audit.json` (`{ "file", "line" }`, the line word for word), in the same commit; also after "keep all". A changed line is offered again.

## Build items of part C

| # | What |
| --- | --- |
| C1 | `skills/setup/audit.md` (new, under 6 KB): the steps above |
| C2 | The ways in: `skills/setup/SKILL.md` (which of the two files), `takeover.md` step 10 (stays under its 6 KB), one border line in `skills/docs-check/SKILL.md` |
| C3 | `rules/playbook-homes.md`: row 9, row 8 says "a working rule", the clean-up points at `skill:setup/audit` |

## Old tests

| Test file | Do | What, or into which test | Part |
| --- | --- | --- | --- |
| `test/unit/root-cause-first.test.js` | update | "lesson home" and "the lesson goes where agents read it" assert the pointer to `playbook-homes` | A |
| `test/install/setup-sweep.test.js` | update | line 246, the architecture row: read from `playbook-homes` | A |
| `test/install/playbooks.test.js` | update | the setup and update table tests (also line 183) and the CLAUDE.md sentence follow the one table | A |
| `test/unit/retro-intake-hooks.test.js` | update | line 79: the reminder's new words | A |
| `test/unit/doc-growth.test.js` | update | one new test: with `docs.homes` set, a new `.claude/rules` and `.claude/agents` file pass | A |
| `test/install/setup-sweep.test.js` | update | the assertion of part A, `architecture ... team playbook`, becomes `architecture ... docs/architecture.md` (row 9) | C |
