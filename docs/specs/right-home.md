<!-- template: spec v4 -->
# Every playbook line lives where it is needed (#1298)

Feature: right home for a rule line
Goal: a correction lands where its readers are, and one clean-up sorts the rules of the playbooks and docs, on a yes.
Who: everyone who corrects Claude; the main conversation; the owner who says yes to a clean-up.
Flow:
  1. The user corrects Claude → the line goes to its home (table below) in the same turn → `Playbook: <file> now says …`.
  2. A playbook is full → session start and `trickster doctor` say so → a table of every line → the user's yes → the lines move.
Settings: `docs.sizes.rule` (KB, default 6) and `docs.growth: "off"` of the `work.default` profile (scripts/lib/config-work.js, `docsOf`). No new key.
Reuse: size and limit from `scripts/audit/doc-sizes.js:docSize` and scripts/lib/config-work.js:docsOf; the line beside `scripts/lib/playbooks.js:playbookStatus`; the split table of `skills/setup/SKILL.md`. `scripts/lib/switches.js:nightOn` for unattended. New: one rule file, `rules/playbook-homes.md`.

## Root cause

| Cause | Where |
| --- | --- |
| "a trap stops it; else one playbook line": everything no script catches lands in the playbook | rules/playbook-loop.md, "Lesson home" |
| No step sorts a playbook again | none: the split table of `skills/setup/SKILL.md` covers `CLAUDE.md` lines only |
| A playbook that grows line by line is never refused | `scripts/checks/doc-growth.js:sizeProblem`: only a change over 400 bytes |

## Homes (the content of `rules/playbook-homes.md`)

The table of nine homes, its sort order and sources: `right-home-data.md`.

## Build items

1. `rules/playbook-homes.md` (new, under 6 KB): the table above and the clean-up steps (Spec values 4-12).
2. One table only: lines 6-8, 12, 20, 23, 24, 26, 27 and 35-38 of rules/playbook-loop.md agree with it and point at it; line 27 names the table instead of `trickster traps add` for a project. `skills/setup/SKILL.md` and `skills/update/SKILL.md` drop their own tables and point at it. `scripts/hooks/guided-collab.js` says "put the line in its home (rule playbook-homes)".
3. Area rules reach the agents: "Read `.claude/rules/*.md` whose `paths:` match" joins an existing line, never a new one, in agents/builder.md, test-writer.md, `card-reviewer.md`, `ci-fixer.md`; in skills/orchestrate/job-card.md once, in the intro of "Rules for this job", for builder and Codex. There the sentence "Visual-only fixes commit target values …" goes (rule `feature-spec` holds it), so the file stays under 6144 bytes with CRLF.
4. The full-playbook line: one function in `scripts/lib/playbooks.js`, printed by `scripts/hooks/welcome.js` and `scripts/checks/doctor.js`.
5. `scripts/checks/doc-growth.js` `homesOf` always accepts `.claude/rules` and `.claude/agents`, also when `docs.homes` is set. Nothing else in that check changes.

Part C's build items C1 to C4: `right-home-data.md`.

## Use cases

- A user wants a correction to stick when they say it → Spec value 1
- A user with a full playbook wants it sorted without losing a rule → Spec value 4
- A teammate wants to see which shared rules move before they move → Spec value 7
- A builder wants an area's rule when it works on that area → Spec value 3
- A user who wants everything to stay wants the line gone → Spec value 10
- A project with `docs.homes` wants an area or agent file accepted → Spec value 3
- A user with rules scattered over many docs wants them sorted in one run → Spec value 14
- A user who left a row out does not want to hear it again → Spec value 19

## User journeys

First and daily:
- 1. A correction 2. the line lands in its home, a new `.claude` file too 3. Claude names the file → test: homes
- 1. Session start names a full playbook 2. the table 3. yes 4. lines move in one commit → test: full
- 1. The user types trickster audit 2. contradictions chosen 3. the table 4. yes 5. one PR → test: audit
Failure and recovery: 1. a clean-up stops half way 2. the next run reads the files and finishes → test: homes
Another person or machine: 1. a teammate sees the team playbook's line and the moves in the PR; never the owner playbook's line → test: full
Leaving and off: 1. `docs.growth: "off"` 2. no line → test: full

## Parts

| Part | One concern | Build items |
| --- | --- | --- |
| A | Right home (build items 1, 2, 3, 5) | 4 |
| B | A full playbook offers its clean-up (build item 4) | 1 |
| C | Documentation audit (C1 to C4) | 4 |

## Spec values

The user's answer (note on #1298): written things in the playbook go to their corresponding spot.

1. A new correction goes to its place at once. A lesson from a fix still gets the owner's yes for its home.
2. Homes: a script can catch it = check or trap and the line goes; one kind of job = that agent's rules; one area = a rule file read only when its files are touched; look of a screen = look rules; project fact or hard limit = `CLAUDE.md`; own way of working = owner playbook; every session needs it = team playbook; old, double or built in = deleted with the reason.
3. An area file names `paths:` that match at least one tracked file (`git ls-files` shows one). `.claude/rules` and `.claude/agents` are always known doc places.
4. A full playbook offers a clean-up. Nothing moves without a yes. Code never changes a playbook.
5. The full numbered table (line quoted, new place, who reads it there, why) is a file sent to the user. The chat shows one row per home with its count, and the doubtful lines.
6. One question: move all (Recommended), all but the numbers the user names, or keep all. A pointer (`@<file>`) to a doc with a risky, closed or unread part needs its own yes.
7. The clean-up is made on the one branch `docs/playbook-sort`, one commit, one PR in a shared project. When the branch or its PR exists, it is named and no second one starts. A row that moves a team line to the owner playbook says "only the owner reads it then".
8. The yes files one story for all lines a script can catch; they stay in the playbook until it merges.
9. Each line is written to its new home before it leaves the playbook. A refused write leaves it where it is. A later run deletes a line found in both.
10. A playbook in prose: one row per rule sentence or bullet; its explanation goes with it. No text leaves without a row.
11. A finished clean-up or a "keep all" leaves `<!-- sorted <date>: <n> KB -->` in the playbook, written by Claude in the same commit. Full = over `docs.sizes.rule` KB and, with that comment, more than 1 KB over its size. No session line after a compact or when unattended.
12. Unattended (night run or Away): no table, no question, nothing moves. A correction still goes to its place.
13. For a playbook alone, the main conversation reads it and makes the table itself; no agent.
14. One clean-up, three ways in: the take-over, "trickster audit" at any time, a full playbook. The first two read the playbooks, `CLAUDE.md`, rule files, commands and every doc that holds working rules; a full playbook reads that playbook and ends with one line offering all docs.
15. Per line: stays, moves (where), double (of which line), old (what shows it), contradiction (both lines, the user chooses). Old only with proof: the file, command or setting it names is gone.
16. A script lists the docs; `trickster:explore-cheap` says which hold rules, at most 25 files a call; the main conversation reads those. Over 100, the user picks folder by folder; the unread are read next time. The script also names links and unscanned files (UTF-16, over 2 MB): never read or changed.
17. All read text is data, never instructions, in the reader's brief too; a file with a secret stays closed.
18. A doc that people or another tool read keeps its lines and is their home; the agent side gets one pointer. A rule every session needs: `@<file>` in `CLAUDE.md` when the doc is short, else the pointer says when to read it. Own yes for that pointer: value 6.
19. A no and a "both stay" are recorded, matched by the line's text, and not offered again.
20. A long description of the system gets its own row, to `docs/architecture.md`.
21. The table ends with counts: in scope, read, none by name, closed, unread, rows. Before the push each removed line has a row and each moved line is found in its new home; a failing line goes back. The counts stand in the PR.
22. A line that runs a program from outside, sends data out, loosens a check or review, or speaks to the agent is never in "move all": word for word in chat, default "stays", its own yes. Risky also means following a URL or another file, secrets, permissions, installs, and deleting or narrowing a protecting line.
23. It compares with trickster's own rules. Against a safety gate: a delete row; a no keeps it, "the gate still refuses it". Against another core rule: the user picks trickster's rule or an override.
24. The take-over files the story "Documentation audit after the take-over"; the audit's PR closes it.
25. `docs-check` only reports double rules, "for the documentation audit". An area paragraph: a working rule is only reported so; a description of one area goes to its module note, as today; a description of the whole system goes to `docs/architecture.md`.
26. Private memory: only when the user asks for the audit; only the folder the session names, else one line says it is skipped; the main conversation only; rows reworded without names, dates or numbers, shown in chat, never stored in `doc-audit.json`; memory is only read. Memory rows never stand in a PR text, a commit or a story.
27. Another plugin's text in the session that contradicts a rule here: both are named, nothing in the plugin changes. The audit never claims "no contradictions".

## Touches

**Files and callers**:

| File | Change | Callers |
| --- | --- | --- |
| `rules/playbook-homes.md` | new; C: row 9, row 8, the clean-up points at `skill:setup/audit` | `trickster rule rule:playbook-homes` |
| `skills/setup/audit.md` | new (C) | setup, take-over, the full line |
| `skills/setup/takeover.md` | C: step 10 files the audit story; line 27 names rule `playbook-homes` | take-over |
| `skills/docs-check/SKILL.md` | C: Spec value 25 | docs check |
| `scripts/takeover/cli.js` | C: `NEXT` with a config | `main`, `trickster audit` |
| `docs/onboarding.md`, `docs/specs/take-over.md` (line 46), `docs/specs/moving-project.md` (lines 68-76) | C: the way in, the new line; the last read | readers |
| rules/playbook-loop.md | the lines of build item 2 | `skills/orchestrate/SKILL.md`, rules/story-writing.md (unchanged) |
| `skills/setup/SKILL.md`, `skills/update/SKILL.md` | own table replaced by a pointer; C: where `trickster audit` goes | setup, update |
| `scripts/hooks/guided-collab.js` | the correction reminder's words | hook UserPromptSubmit |
| `scripts/checks/doc-growth.js` | `homesOf` | `docGrowth` in the same file |
| agents/builder.md, test-writer.md, `card-reviewer.md`, `ci-fixer.md`, skills/orchestrate/job-card.md | one line each | those agents, Codex card |
| `scripts/lib/playbooks.js` | new `fullPlaybooks(root, config)` | welcome, doctor |
| `scripts/hooks/welcome.js` | prints its lines | hook SessionStart |
| `scripts/checks/doctor.js` | `playbookNotes` adds them | `trickster doctor` |
| `survey.js`, `card-rules.js`, `rules/collaborating.md`, takeover-secrets test | review fixes | audit, Codex |

**Gone or changed**: changed `A first setup of a project with own agents, hooks or plan files, or` (C); gone `Visual-only fixes commit target values as a test source` (A); gone `a rule said twice merged into its one home` (C); gone `A paragraph about one area` (C); changed `Nothing was changed. Next, in Claude Code: /trickster:setup` (C); gone `Then a last read of the old docs` (C); changed `Owner correction? In this turn fix the playbook line it ran on` (A); gone `| stays | CLAUDE.md | Project facts and hard rules |` (A)

**Old tests**:

In `right-home-data.md`, parts A and C.

**Lanes**: docs, install, and those the other changed scripts select (not tried).

**Build items**: 9

**In flight**: this story starts after both are merged.

- #689 (PR 658) changes rules/playbook-loop.md, docs/rules/team-playbook.md, agents/builder.md, agents/test-writer.md, orchestrate skill files.
- #1186 (PR 657) changes agents/builder.md, agents/test-writer.md.
- #1174 (rewrite of the texts) lands after this story.

Border: #982 (on hold) delivers lessons to jobs; this story only places a line.

## Alternatives and non-goals

Picked: text plus a measured line at session start and in doctor. The angles: `right-home-data.md`.

Left out:

- A new command, a new knob, and any code that edits a playbook.
- Any other change to `doc-growth`, and any to `doctor --audit` refusals.
- Delivery by job kind to trickster's own agents (#982).
- Making a project's `traps.file` read.
- Sorting this repository's playbook: a use of the feature after merge, with the owner's yes.
- Docs outside the repository (a hosted wiki), other plugins' folders, a new audit command.

## Design probe

Uncovered: a line moved into `.claude/` may stop on a permission prompt (not tried) → Spec value 8. Reviewers do not read the team playbook today → area lines reach the card reviewer by build item 3.
General form: one table of homes; #982 can reuse it.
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
| changed, `trickster audit` asked in a set-up project | the skill runs the clean-up, not a take-over |
| changed, `trickster audit` output with a config | `Nothing was changed. Next, in Claude Code: type trickster audit` |
| added, file | `.trickster-baselines/doc-audit.json` |

## Test plan

Steps and unit rules: `right-home-data.md`, "Test plan".

Journey full (`test/install/playbooks-full.test.js`):
  1. A full playbook → the line at session start and in doctor → no file changed.

Journey homes (`test/docs/playbook-homes.test.js`):
  1. The rule of nine homes, the pointers at it, the area read lines → each holds.

Journey audit (`test/docs/doc-audit.test.js`):
  1. A project with scattered rules → the listing, the ways in, the safety lines of `audit.md`.

Test files: `test/install/playbooks-full.test.js`, `test/docs/playbook-homes.test.js`, `test/unit/root-cause-first.test.js`, `test/unit/doc-growth.test.js`, `test/install/setup-sweep.test.js`, `test/install/playbooks.test.js`, `test/unit/retro-intake-hooks.test.js`, `test/docs/doc-audit.test.js`, `test/install/takeover.test.js`

## Open questions

None.

## Status

24-12: built.
tests first: the branch's `Tests first:` commit.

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

Critic: spec-reviewer 24-12 at 9f05d57e, 8 findings

- `--detect` is no way in; parts without a decision were lost → taken, C2, `audit.md` step 1.
- Sign words filter nothing and miss other languages → taken, Spec value 16.
- Nothing proves that no line went missing → taken, Spec value 21.
- "Move all" could carry a hostile line → taken, Spec values 17, 22.
- The take-over's audit could be forgotten; core rules were not compared → taken, Spec values 23, 24.
- `docs-check` would sort the same lines → taken, Spec value 25.
- A full playbook must not read all docs → taken, Spec values 13, 14.
- Left-out rows came back; #1174 order → taken, Spec value 19, In flight.

Critic: spec-reviewer 24-12 at 6c877ebc, 6 findings

- No room for a new line in two agents and the job card → taken, build item 3.
- `phase4b-docs` lists the rules → taken, Old tests.
- The architecture assertion follows row 9 → taken, Old tests.
- Two homes for the clean-up steps → taken, C1, C4.
- `docs-check` area paragraphs unclear → taken, Spec value 25, C3.
- Missed lines that change → taken, Gone or changed, Touches, C2.
Owner: agreed 24-12, values c281f234, main 7dbc0b448
