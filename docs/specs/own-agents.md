<!-- template: spec -->
# A project's own agents and skills work like the built-in ones (#1198)

Feature: an **extensible workflow**: the core stays fixed, and each project adds its own agents and skills to it, in trickster's form.
Targets: none (no screen changes; the agents section already shows any agent by its name)
Who: a user who sets up trickster in any kind of project.

## Why

- The user: "trickster should create agents and skills in its form of workflow for the users", for any type of project.
- Example: a chat bot project asks for a "command tester" that runs after each build, before the merge. Today it can run, but no step starts it and its result counts for nothing.

| Use case | Spec value |
|---|---|
| Says in own words what the project needs | 1 |
| Wants the agent to run at its moment by itself | 4, 5 |
| Wants its "no" to stop the merge | 6 |
| Wants a built-in agent to know one more thing | 9 |

## What exists and stays

Tried on 23-12 in a throwaway project with the real hooks; "read": only read in the code.

| Today | Result | Where |
|---|---|---|
| An agent file in `.claude/agents/`, started with a job card's brief | runs; tied to the story; shown in the agents section and by `trickster agents` | `scripts/hooks/agents-status.js` |
| Its hand-back | accepted, saved on the story as a report; "CHANGES" there stops nothing | `scripts/hooks/agent-gates.js:31` |
| `{ "kind": "agents", "dir" }` in the config | two readers: `doctor` (a missing `description:` only), the dashboard (shows it nowhere) | `scripts/checks/doctor.js:33`, `scripts/dashboard/registry.js:41` |
| `trickster next` after a build | names the reviewers, never the project's agent | `scripts/story/next.js` |
| A verdict of the agent | refused: only core reviewers (read) | `scripts/story/verdict.js:41` |
| `review.reviewers`, the key the code reads for more reviewers | **dead**: the config check refuses it, "review: unknown key" | `scripts/hooks/agent-gates.js:29` |
| Effort in the agent's own file | not checked: `max` started | `scripts/hooks/agent-slots.js:59` |
| Merge | asks for card and security only (read) | `scripts/checks/short-path.js:33`, `scripts/ship/review-refusal.js` |
| An own file named like a core reviewer | the name's prefix is cut, so it can speak as the core one (read) | `scripts/hooks/agents-status.js:32` |
| Override | replaces a whole core file; later core changes are missed, an update only warns | `scripts/lib/overrides.js` |

Claude Code gives these, so they are not built twice:

| Part | What it gives |
|---|---|
| `.claude/agents/<name>.md` | `name`, `description`, `tools`, `model`, `effort`; new files seen within seconds; unknown fields ignored without a word |
| `.claude/skills/<name>/SKILL.md` | the same for skills; Claude starts one by its `description`, the user by `/<name>` |
| Not given | a place after a step, a result that counts, a check of the form |

### Four kinds of project

| Step | Bot | Website | Library, command line | Documents only | Answer |
|---|---|---|---|---|---|
| Setup finds the test command | pytest, npm | npm | npm, pytest; **not Rust, Go, Java** | **none** | left to #1193, value 4 |
| Check and merge without a test command | not hit | not hit | **false green** | **false green** | left to #1193, values 1-3 |
| Tests first, screens, look step | works; no screens (`ui: null`) | works | as bot | no code, no test asked | none needed |
| Picture of a screen that is no web page | **no** | not needed | **no** | not needed | left out, stays in #963 |
| Reviewer that knows the project | **missing** | **missing** | **missing** | **missing** | this story |
| Ship and merge | need GitHub | same | same | same | left out: GitHub stays a condition of trickster |

## Spec values

1. **The user asks in own words.** Skill `extend` ("I need something that tests my bot's commands", or `/extend`). It first looks for an answer that needs no new agent, and says which it found:

   | The wish | Answer |
   |---|---|
   | one command decides it | a lane |
   | a built-in agent does it, but lacks a fact about the project | an addition to that agent or rule (value 9) |
   | a built-in agent does it, but wrongly for this project | an override, as today |
   | steps the main conversation follows | a skill |
   | a judgement or job of its own, with fresh eyes | an agent |

   - Then one round of at most 4 questions: its job, when it starts, for which files, what its result does. Never what the wish already says.
2. **The form.** Files live in the project's repository, so an update never touches them: `.claude/agents/<name>.md` or `.claude/skills/<name>/SKILL.md`. `trickster extend check <name>` refuses a file outside the form and names every fault at once:

   | Part | Agent | Skill |
   |---|---|---|
   | Head | `name` (as the file), `description` from "Use when", `tools`, `model`, `effort` | `name`, `description` from "Use when" |
   | Body | reads rule `agent-traps`; Input, Steps, Limits, Report (rule `agent-reports`) | numbered steps, how it ends |
   | Limits | effort `low` or `medium`; `tools` listed, no `*`, never `Agent`; `Edit` only when its job is to change files, never with result `stop` | no wider permission (`allowed-tools`) |
   | Size | 6 KB | 6 KB |
   | Name | not a core agent, skill, rule or gate | same |

   - Refused: `permissionMode`, `hooks` and `mcpServers` in an agent, `hooks` in a skill.
3. **Tried once before it counts.** The skill gives the agent one sample job; for result `stop` the sample holds one planted fault that it must find.
   - A fresh agent gets the file as its brief, with the listed tools only: a session may not see a new file in another worktree.
   - Proof: its hand-off file, newer than the agent file, first line a status word (`CHANGES` for the planted fault). A failed try: improve and try again, at most twice, then ask the user.
   - A skill is run once on a sample, with no config entry: Claude Code calls it by its description.
4. **Its place is one entry**, written by `trickster extend place <name> --start built --files "src/commands/**" --result stop --tried <hand-off>`:

   `{ "kind": "agent", "name": "command-tester", "start": "built", "files": ["src/commands/**"], "result": "stop", "tried": "3f9c1a20b7de" }`

   | Key | Values | Default |
   |---|---|---|
   | `start` | `built` (after each build, beside the reviewers), `ask` (only when asked) | `ask` |
   | `files` | patterns; it is asked for only when the change touches one | all files |
   | `result` | `report`, `stop` (needs `start: built`) | `report` |
   | `tried` | hash of the agent file at its try; line ends do not count | none: it does not count yet |

   - The file and the entry go in one PR. A config change already takes the risky route: the security-reviewer reads it.
5. **The next step names it.** After a build, `trickster next` adds one line per agent whose `files` match: `also start command-tester (stops the merge) with: Job card on story #12, branch feature/x. …`. Skill `orchestrate` starts what `next` names.
6. **`stop` makes it a reviewer.** It records its verdict with `trickster verdict`, like the core ones; rounds, findings and the round cap work as for them.
   - `approved` is written, and the merge passes, only with its APPROVED. The approval stands until a file under its `files` changes; with approval carry off, only at the same commit.
   - Refusal: `PR #7: #12 needs command-tester's APPROVED at 1a2b3c4: start it with trickster next 12`.
   - `report` never stops: the merge prints `command-tester did not run` and goes on.
   - It can only add a stop: core reviews, checks and gates are asked as before, in every check profile. The user's accept at the round cap answers its CHANGES too.
7. **No dead end.** The merge reads the entries of the base, never of the PR. A PR that changes only `trickster.config.json` and `.claude/**` asks for no own agent, so an entry whose file is gone can always be taken out. An open CHANGES of an agent counts only while the base has its entry.
   - An unread diff asks for every `stop` agent. A PR without a story that needs one: refused, with the `story add` command that the security review names today.
   - A start is refused when the file of a placed agent has effort above medium, or an own file has a core agent's name with no override.
8. **`trickster doctor` says what is wrong**, one line each, never a new exit code:
   - `note: agent <name>: nobody calls it (no entry, not named in CLAUDE.md, a playbook, a rule or a skill); place it with trickster extend place, or delete it`
   - `note: agent <name>: changed since its try; try it again` (it still counts: an edit never turns a stop off)
   - `problem: agent <name>: entry without a file` · `… not tried, does not count yet` · each fault of value 2
9. **Adding to a core part** (from #963): `{ "kind": "override", "adds": "agent:card-reviewer", "file": "docs/rules/card-reviewer-more.md" }`. The core text stays and follows updates; the project's text comes after it.
   - `trickster rule` prints both, the project's under `## This project adds`. For an agent, the session start and the job card's brief carry the line `Also read: <file>`.
   - One `adds` or `replaces` per core part. A safety gate is refused, as today. Size 6 KB.
10. **Project-neutral core**: examples and tests use made-up names; the test of neutral words covers the new skill.

Owner questions (the draft follows the first option):

| # | Question | Options |
|---|---|---|
| 1 | What may a new agent do when the user does not say? | **report only (Recommended)**: it stops a merge only when the user picks that · stop the merge |
| 2 | At which moments can it start by itself? | **after the build, or on request (Recommended)** · also after the spec draft and after the merge: one more part |
| 3 | Is "add to a core agent or rule" (#963) in this story? | **yes, as the last part (Recommended)**: most wishes need this, not a new agent · no, release with parts A and B |

## Parts

| Part | One concern | Build items |
|---|---|---|
| A | An own agent has a place, and its result counts | 1 entry kind `agent`, format 22, one reader `own-agents.js` · 2 verdict and start (values 6, 7) · 3 `approved` and merge ask for it · 4 `next`, the brief, skill `orchestrate` |
| B | Trickster makes one | 1 `trickster extend check` and `place` · 2 skill `extend`, its map entry, the `/skills` row, setup's "need" story points to it · 3 doctor's lines |
| C | A project adds to a core part | 1 `adds` in the config · 2 `trickster rule`, session start, brief · 3 doctor and update name it |

- Order: A, B, C. Each ships alone: after A an entry written by hand works; B writes it; C needs neither. The release needs A and B.

## Touches

Route: risky (config format, hooks, merge gate): security-reviewer twice, test-writer first.

| Part | Files | Lanes |
|---|---|---|
| A | new `scripts/lib/own-agents.js` (the schema too: `config.js` has 258 of 260 lines); `scripts/lib/config.js`, `migrations.js`, `trickster.config.json`; `scripts/hooks/agent-gates.js` (the dead key goes), `agent-slots.js`, `review-settle.js`; `scripts/ship/review-refusal.js`, `accept.js`; `scripts/story/next.js`, `cards.js`; `skills/orchestrate/notice.md` | lib, story, merge, unit, docs |
| B | new `scripts/extend/cli.js`, `skills/extend/SKILL.md`; `bin/trickster.js`, `scripts/checks/doctor.js`, `scripts/story/workflow-map-others.js`, `scripts/install/setup.js`, `skills/skills/SKILL.md` | unit, story, install, docs |
| C | `scripts/lib/config.js`, `overrides.js`, `scripts/hooks/welcome.js`, `scripts/story/cards.js`, `bin/trickster.js`, `scripts/install/update-parts.js` | lib, story, install, unit |

- `docs/specs/trickster.md` is at its 800 lines: "Config file" and "Overrides" are rewritten, no line added.
- #1193 changes `doctor.js` and setup too: build after it merges.

## Alternatives and non-goals

| Considered | Why not |
|---|---|
| The place in the agent file's own head | a gate must be read from the base's config |
| Bring `review.reviewers` to life | it says who may give a verdict, not when, for which files, or that it is needed |

- Not in this story: pictures of screens that are no web page (stays in #963); own agents that build from a job card; own agents in the work profiles' settings; sharing between projects; a page to manage them.
- The old kinds `agents` and `skills` (a folder) stay valid, unchanged.

## Design probe

| Question | Answer |
|---|---|
| Worst abuse | an agent that always approves: the core reviews still decide |
| Cost | one more agent per build that touches its `files` |
| Not known yet | how well such agents find real faults: the first real run shows it |

## Test plan

| Can fail | Test |
|---|---|
| A needed agent never ran and the merge passes | `own-agents-merge`: `stop`, matching file, no verdict → refused by name; other file → passes; also with check profile `quick` |
| A "no" is lost | `own-agents-verdict`: CHANGES holds `approved` and the merge; a fix and APPROVED release it |
| Two at once: card-reviewer and own agent approve in the same second | `own-agents-verdict`: exactly one `approved`, written by the later one |
| Stale state: approved, then a new commit | `own-agents-merge`: a file under `files` changed → asked again; another file → stands |
| A PR lets itself off | `own-agents-merge`: the PR removes the entry or empties the agent file and changes code → the base's entry counts |
| Crash halfway: file written, no entry | `extend-place`: doctor names it; running `place` again finishes; the config is never half written |
| A manual change: file deleted or edited | `extend-doctor`: both lines; the PR that takes the entry out merges |
| A dangerous file | `extend-check`: every fault of value 2, all named in one run |
| A core name taken | `own-agents-verdict`: own `card-reviewer` without an override is refused at its start; with one it runs as today |
| An untried agent counts | `extend-place`: no hand-off, an older one, or APPROVED on the planted fault → refused, config unchanged |
| An addition hides the core text | `core-adds`: rule, skill and agent keep the core text; a gate is refused; an update keeps the project's file |
| **First real run** | a fresh project that is no website: one wish typed in Claude Code → agent made, tried, placed; the next build starts it, a planted fault stops the merge |

## Old tests

- `test/lib/phase2-config.test.js:116` (kinds and unknown keys): gains the kind `agent`.
- `test/story/brief-names-story.test.js` and `verdict-command.test.js`: the list of reviewers now comes from the entries.
- `test/docs/phase4b-docs.test.js`, `test/unit/workflow-map.test.js`: skill and command `extend`. None is deleted.

## Rollout

- Part A: config format 22. The migration changes only the number, with its test; this repository's config moves in the same PR. Why a number: an older copy then says "update trickster", not "unknown kind".
- Part C adds the key `adds`: format 23 the same way, or 22 when released with A.
- Without an entry nothing changes. Off: take the entry out by PR.

## Status

- 23-12: draft. Next: the critic, then the Q&A with the three owner questions.
- To check in part B: a running session sees the new agent after the merge (documented, not tried).

## Critique
