<!-- template: spec v4 -->
# A project's own agents and skills work like the built-in ones (#1198)

Goal: an **extensible workflow**: the core stays fixed, and each project adds its own agents and skills to it, in trickster's form.
Who: a user who sets up trickster in any kind of project.
Targets: none (no screen change).
Not included: adding text to a core agent, and pictures of screens that are no web page (both stay in #963); own agents that build from a job card or start at another moment; own agents in the work profiles; sharing between projects; a page to manage them.
Reuse: `baseGate` (`scripts/ship/context.js`), `riskyList` (`scripts/story/route.js`), `loadOverrides` (`scripts/lib/overrides.js`), the core reviewers' verdict, round cap and carry. New: `scripts/lib/own-agents.js`, the one reader of the entries.

- Example: a chat app project asks for a "command tester" after each build. Today no step starts it and its result counts for nothing.

## Use cases
- Says in own words what the project needs → Spec value 1
- Wants a built-in agent to know one more fact → Spec value 1
- Wants proof that the new agent works → Spec value 3
- Wants the agent to run after each build by itself → Spec value 5
- Wants its "no" to stop the merge → Spec value 6
- Deletes the agent's file and must still be able to merge → Spec value 7

## User journeys
First and daily:
- 1. the user types a wish 2. `extend` makes the file, tries it, places it by PR 3. the entry is on the base → test: extend-place
- 1. a build touches its `files` 2. `next` names the agent 3. it approves 4. `merge` passes → test: own-agents-merge
Failure and recovery:
- 1. the agent says CHANGES 2. the merge is refused by name 3. a fix, then APPROVED 4. merged → test: own-agents-verdict
Another person or machine:
- 1. another clone merged the entry 2. after the next fetch this clone asks for the agent too → test: own-agents-merge
Leaving and off:
- 1. the file is gone on the base 2. the refusal says so 3. a PR takes the entry out 4. nothing asks for it → test: own-agents-merge

## What exists and stays

Tried on 23-12 in a throwaway project with the real hooks; "read": only read in the code.

| Today | Result | Where |
|---|---|---|
| An agent file in `.claude/agents/`, started with a brief | runs; tied to the story; shown in the agents section | `scripts/hooks/agents-status.js` |
| Its hand-back | saved on the story as a report; "CHANGES" there stops nothing | `scripts/hooks/agent-gates.js:31` |
| `trickster next` after a build | never names it | `scripts/story/next.js` |
| Its verdict | refused: only core reviewers (read) | `scripts/story/verdict.js:41` |
| `review.reviewers`, the key the code reads for more reviewers | **dead**: the config check refuses it | `scripts/hooks/agent-gates.js:29` |
| Merge | asks for card and security only (read) | `scripts/checks/short-path.js:33` |
| An own file, or another plugin's agent, named like a core reviewer | can speak as the core one: the prefix is cut, the mark `other` is not read (read) | `scripts/story/verdict.js` |
| A PR with an agent file and code | the file is no risky path (read) | `scripts/story/route.js` |

- Claude Code gives the files and the start by `description`; no place after a step, no result that counts, no check of the form.
- Chat app, website, library, documents only: each lacks a reviewer that knows the project. No test command found is #1193.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | An own agent has a place, and its result counts | 4 |
| B | Trickster makes one | 3 |

- A: 1 entry kind, format step, reader, risky path · 2 verdict and start · 3 approved, carry and merge · 4 `next`, the brief, skill `orchestrate`
- B: 1 `trickster extend check` and `place` · 2 skill `extend`, its map entry, the `/skills` row, setup's "need" story points to it · 3 doctor's line
- Order: A, B. After A an entry written by hand works, without a skill. The release needs both.

## Spec values

1. **The user asks in own words.** Skill `extend` ("I need something that tests my tool's commands", or `/extend`) first looks for an answer that needs no new agent, and says which it found:

   | The wish | Answer |
   |---|---|
   | one command decides it | a lane |
   | a built-in agent does it, but lacks a fact about the project | one line in `CLAUDE.md` or the team playbook, works today |
   | a built-in agent does it, but wrongly for this project | an override, as today |
   | steps the main conversation follows | a skill |
   | a judgement or job of its own, with fresh eyes | an agent |

   - Then one round of at most 4 questions the wish does not answer: its job, its files, after each build or on request, whether its "no" stops the merge.
2. **The form.** Files live in the project's repository, so an update never touches them: `.claude/agents/<name>.md` or `.claude/skills/<name>/SKILL.md`. `trickster extend check <name>` refuses a file outside the form and names every fault at once:

   | Part | Agent | Skill |
   |---|---|---|
   | Head | `name` (as the file), `description` from "Use when", `tools`, `model`, `effort` | `name`, `description` from "Use when" |
   | Body | reads rule `agent-traps`; Input, Steps, Limits, Report (rule `agent-reports`) | numbered steps, how it ends |
   | Limits | effort `low` or `medium`; `tools` listed, no `*`, never `Agent`; `Edit` only when its job is to change files, never with result `stop`, which needs `Bash` or `PowerShell` | no wider permission (`allowed-tools`) |
   | Refused keys | `permissionMode`, `hooks`, `mcpServers` | `hooks` |
   | Size | 6 KB | 6 KB |
   | Name | not a core agent, skill, rule, gate or role (`codex`, `general-purpose`) | same |
3. **Tried once before it is placed.** The skill gives the agent one sample job; for result `stop` the sample holds one planted fault that it must find.
   - A fresh agent gets the file as its brief: a session may not see a new file in another worktree.
   - Proof: its hand-off file, newer than the agent file, first line a status word (`CHANGES` for the planted fault). A failed try: improve and try again, at most twice, then ask the user.
   - A skill is run once on a sample and needs no entry: Claude Code calls it by its description.
4. **Its place is one entry.** It means "after each build" and counts once it is on the base. On request needs no entry.

   `{ "kind": "agent", "name": "command-tester", "files": ["src/commands/**"], "result": "stop" }`

   | Key | Values | Default |
   |---|---|---|
   | `files` | patterns; it is asked for only when the change touches one | all files |
   | `result` | `report`, `stop` | `report` |

   - Written by `trickster extend place command-tester --files "src/commands/**" --result stop --tried <hand-off>`. `place` refuses without a passed try; the try is not kept in the config.
   - The file and the entry go in one PR. The file of every entry is a risky path, like the config, also in a PR that holds code too: the security-reviewer reads each change of it.
5. **The next step names it.** `trickster next` adds one line per agent as soon as the story's branch has a commit that touches its `files`, built or not, until it answered. A change of documents only, which has no builder, gets it too.
   - Example: `also start command-tester (stops the merge) with: Job card on story #12, branch feature/x. …`. Skill `orchestrate` starts what `next` names.
6. **`stop` makes it a reviewer.** It records its verdict with `trickster verdict`, like the core ones; rounds, findings and the round cap work as for them.
   - `approved` is written, and the merge passes, only with its APPROVED. The approval stands until a file under its `files` changes; with approval carry off, only at the same commit.
   - The user's accept at the round cap stands for its APPROVED at that head. A later commit asks for it again.
   - Refusal: `PR #7: #12 needs command-tester's APPROVED at 1a2b3c4: start it with trickster next 12`.
   - `report` never stops: the merge prints `command-tester did not run` and goes on.
   - It can only add a stop: core reviews and gates stay, in every check profile.
7. **One source, no dead end.** Verdict, start, `next`, `approved` and merge all read the entries of the fetched base, never of the branch. So a PR cannot let itself off.
   - File gone on the base: `PR #7: #12 needs command-tester, but its file is gone: take its entry out in a PR of its own`. A PR that changes only `trickster.config.json` and `.claude/**` asks for no own agent.
   - An open CHANGES of an agent counts only while the base has its entry.
   - An unread diff asks for every `stop` agent; with the base unread no approval is written while this checkout has a `stop` entry. A PR without a story that needs one: refused, with the `story add` command that the security review names today.
   - A verdict under a core name counts only from trickster's own agent or an override on the base. Who an agent is: the plugin of its type, marked at its start. Another plugin's agent, or a core name with no mark, is refused.
   - A start is refused when the file of a placed agent has effort above medium.
8. **`trickster doctor` keeps one line** for an entry that can never work, and never a new exit code:
   - `note: agent command-tester: its file .claude/agents/command-tester.md is missing`
   - `note: agent command-tester: no file of this project matches src/commands/**, so nothing ever starts it`
9. **Project-neutral core**: examples and tests use made-up names; the test of neutral words covers the new skill.

## Touches
**Files and callers**:
- A, config: new `scripts/lib/own-agents.js` (the schema too: `config.js` has 258 of 260 lines); `scripts/lib/config.js`, `scripts/lib/migrations.js` (259 lines), `trickster.config.json`; `scripts/story/route.js` (`riskyList` and the list in `routeOf`)
- A, verdict and start: `scripts/story/verdict.js`, `scripts/hooks/agent-gates.js` (the dead key goes), `scripts/hooks/agents-status.js`, `scripts/hooks/agents-status-recover.js`, `scripts/hooks/agent-slots.js`
- A, merge: `scripts/hooks/review-settle.js`, `scripts/ship/review-refusal.js`, `scripts/ship/accept.js`, `scripts/ship/approval-carry.js` (knows only card and security, lines 136 and 158)
- A, next step: `scripts/story/next.js`, `scripts/story/cards.js`, `skills/orchestrate/notice.md`
- B: new `scripts/extend/cli.js`, `skills/extend/SKILL.md`; `bin/trickster.js`, `scripts/checks/doctor.js`, `scripts/story/workflow-map-others.js`, `scripts/install/setup.js`, `skills/skills/SKILL.md`
- Texts: `docs/specs/trickster.md` is at its 800 lines: "Config file" is rewritten, no line added

**Old tests**:
- `test/lib/phase2-config.test.js` "extensions: a known kind with its own keys": gains the kind `agent`
- `test/story/phase4-tests-first.test.js` "gatedRoles: …": the own reviewer comes from an entry, no longer from `review.reviewers`
- `test/story/brief-names-story.test.js`, `test/story/verdict-command.test.js`: the list of reviewers comes from the entries
- `test/docs/phase4b-docs.test.js`, `test/unit/workflow-map.test.js`: skill and command `extend`. None is deleted

**Lanes**: lib, story, merge, unit, install, docs
**Build items**: 7
**Route**: risky (config format, hooks, merge gate): security-reviewer twice, test-writer first.
**In flight**: #1191 changes `scripts/lib/migrations.js`, `scripts/lib/config.js`, `scripts/story/next.js`, `scripts/story/cards.js`, `scripts/checks/doctor.js` and `bin/trickster.js` too: whoever is second merges main first. #1193 changes `scripts/checks/doctor.js` and setup: part B after it. #1151 names `scripts/story/verdict.js`, `scripts/hooks/agent-gates.js` and `scripts/ship/review-refusal.js`.

## Alternatives and non-goals
| Rejected | Why |
|---|---|
| The place in the agent file's own head | a gate must be read from the base's config |
| Bring `review.reviewers` to life | it says who may give a verdict, not for which files |
| A key for the moment, or a hash of the try | one moment is enough; security reads each change of the file |

- The old kinds `agents` and `skills` (a folder) stay valid.

## Design probe
Uncovered: an agent that always approves → Spec value 6 (the core reviews still decide).
General form: a reviewer is a name, the files it reads and what its "no" does.
Wins: a project's own check has fresh eyes and a real stop.
Cost: one more agent per matching build.
Changeability: one reader; another moment is one more key.

## Rollout
- One format step for the whole story, in part A: the next free number at its merge (24 today). The migration changes only the number, so an older copy says "update trickster"; this repository's config moves in its own PR after the merge.
- Without an entry nothing changes.

## Contract
| Item | Change |
|---|---|
| Config `extensions` | new kind `agent`: `name`, `files`, `result` |
| Commands | new `trickster extend check` and `trickster extend place` |
| `trickster verdict`, `next`, merge | values 5, 6 and 7 |

## Test plan
Journey own-agents-merge (`test/merge/own-agents-merge.test.js`), a real `trickster` run, fake `gh`:
  1. `stop`, a matching file, no verdict → refused by name, also with check profile `quick`; another file → passes
  2. Documents only, its `files` match → `next` names it before any build state, the merge asks for it
  3. Approved, then a new commit: a file under `files` → asked again; another file → stands; carry off → asked again
  4. The PR takes the entry out, or empties the agent file, and changes code → the base's entry counts
  5. The entry reaches the base from another clone → asked for after the fetch, by `next` and merge alike
  6. File gone on the base → the line of value 7; the PR that takes the entry out → merges
  7. `report` did not run → one line, merged
Journey own-agents-verdict (`test/story/own-agents-verdict.test.js`):
  1. CHANGES → no `approved`, merge refused; a fix and APPROVED → released
  2. card-reviewer and the own agent approve in the same second → exactly one `approved`, by the later one
  3. The user's accept at the round cap → stands at that head; a new commit → asked again
  4. Refused: a core name from another plugin, or from an own file whose head says it; with an override → as today
  5. Refused: a start with effort above medium; a verdict of an agent only the branch has an entry for
Journey extend-place (`test/story/extend-place.test.js`):
  1. A good file and a passed try → the entry is written, the config is valid
  2. Refused: no hand-off, an older one, APPROVED on the planted fault → config unchanged
  3. A dangerous file → every fault of value 2, all named in one run
  4. Stopped halfway: file written, no entry → `place` again finishes; the config is never half written
  5. File deleted, or `files` that match nothing → doctor's line, exit code as before
Rules (unit tests): `test/unit/own-agents.test.js`: defaults, unknown keys, the same name twice; the file of an entry is risky, with code in the PR too; the migration.
First real run: a fresh project that is no website, one wish typed in Claude Code → agent made, tried, placed; the next build starts it, a planted fault stops the merge.
Can still fail: a running session may not see the new agent after the merge; the first real run shows it.
Test files: `test/merge/own-agents-merge.test.js`, `test/story/own-agents-verdict.test.js`, `test/story/extend-place.test.js`, `test/unit/own-agents.test.js`

## Critique
Critic: spec-reviewer 2026-12-23 at ecab5884, 8 findings, all taken
- 1: an agent file in a PR with code is no risky path → Spec value 4: the file of every entry is one
- 2: steps read different entries, and the carry knows only card and security → Spec value 7: the fetched base for all; `scripts/ship/approval-carry.js` in Touches
- 3: the accept at the round cap and a file that is gone led nowhere → Spec values 6 and 7
- 4: a change of documents only is never "built", so nothing named the agent → Spec value 5, one case in the merge test
- 5: `start`, `tried` and three doctor lines were more than needed → Spec values 4 and 8: name, files, result; one line kept
- 6: another plugin's agent or an own file could speak under a core name → Spec value 7, one row in the verdict test
- 7: two format numbers, #1191 not named, the old template → Rollout, Touches, spec v4
- 8: two questions had a clear default and part C was too much → no owner question; adding to a core agent stays in #963
Owner: recommended answers, unattended 23-12, values bcc5d271, main ae7293d90

## Status
Critic's findings in, 2026-12-23. Decided unattended (each the recommended answer):
1. An agent only reports unless the user picks "stop the merge"; an entry means after each build; on request needs no entry.
2. Adding text to a core agent is not in this story and not before the friends release: a line in `CLAUDE.md` or the team playbook does it today.

Tests first: the commit "Tests first: own agents and skills (failing)" on this branch.
Built: values 1 to 9. Not run: the first real run (waits for the account).
