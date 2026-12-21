<!-- template: spec v4 -->
# Workflow gaps run 21-12: hook caller identity, verdict branches, approvals over clean merges, spec and branch links (#1142)

Goal: seven gaps of the 21-12 runs stop costing hand repairs: the main conversation is not refused as a subagent, a late verdict is judged on its own branch, a gate PR keeps approvals over a clean merge of main, a docs-branch story and a punch list find their spec, branch and PR.

Targets: none (no screen change).

Not included: a new story for a gap met in the build (a note on #1142), the resume registry of #1156, other callers of `callerAgent`, any config key change.

Main story #1142 owns this spec (owner 21-12); folded in: #1146 and #1168 (A), #1145 and #1156 (B), #1143 and #1144 (D), the related-story finder (E). One branch, one PR (#1164): parts are steps; A and C touch a hook and a merge gate (risky route).

## Use cases
- Main runs `lanes --unapproved` or `story batch` while an agent runs → Spec value 1
- An agent runs the same → Spec value 2
- A resumed reviewer holds an older story's merged PR → Spec value 3
- A verdict is refused for a brief without the card line → Spec value 4
- A gate PR meets a clean merge of main, or a hand edit → Spec value 5
- A docs-branch story's builder starts → Spec value 7
- A spec names a punch list; its branch is shipped → Spec value 9
- A main story is drafted; related open stories exist → Spec value 11
- A fourth gap shows up in the build → Not included

## User journeys
First and daily: main lists lanes while a reviewer runs; a clean merge keeps approvals; a docs-branch builder gets its own branch; a punch list spec is found and shipped; a main's draft shows one related table. → test: gaps-run-21-12
Failure and recovery: an agent is still refused (also with a main line of the verb in the window); a brief without the card line names the form; a hand edit or hand-resolved merge is not carried. → test: gaps-run-21-12
Another person or machine: agent and main run one verb in one second, both refused; another clone's story is never linked by a heading. → test: gaps-run-21-12
Leaving and off: `approvalCarry` off carries nothing; a heading naming two stories links none; unattended closes duplicates only. → test: gaps-run-21-12

## Spec values
1. The caller is told by the harness: the hook's payload `agent_id` (null for the main conversation) is already logged for every Bash, PowerShell and Monitor call (`fact-guard.js:152`), and `callerAgent` reads only that log. The only new work: log the text of `trickster lanes --unapproved` (`storyText`) and a `matches` branch for it. No field, flag or environment value an agent can write picks the caller.
2. `lanes --unapproved` is logged and matched (its cause is proven: `lanes-cli.js:35-36` has no logged text, so the window rule refuses on any unclaimed agent line in 30 s). A1 starts with a failing reproduction of the `story batch add|order|remove` refusal; if it cannot be reproduced the batch verbs leave this value and Part A is `lanes` only. Verb tier (owner 21-12: narrow): when a call's own text is unmatched for a known reason (text cut at `CMD_MAX` 300, a `;` inside `--why` splitting the log text), a main-conversation line logged with the same verb counts as the caller only if no agent line of that verb is in the 30 s window; every other unmatched case keeps the window rule and refuses. The window stays 30 s.
3. `lateAt` skips a pr fact whose PR has a later `merged` or `closed` fact, and a pr fact whose `data.branch` differs from the brief branch of the agent; it takes the newest remaining one, else none (the verdict is judged at the local head of its brief branch). The merged test is `links.staleMerge(item, pr)` (#1164), no second rule; `branchHead(ctx, id)` is called first and its branch is passed into `lateAt(ctx, id, item)` (`agent-gates.js:78-93`).
4. The refusal without a branch names the form: `the branch of its brief does not resolve: start the brief with "Job card on story #<id>, branch <branch>" (trickster story card brief <id> prints it)`, with the story id of the agent's entry when it has one; with a branch that is not a local branch it says `branch <b> is not a local branch here`.
5. A PR whose paths include a file `riskyHit` flags keeps its approvals (owner 21-12: only over pure clean merges of main and version commits, no subject-preserving edit) over a chain that holds only clean merges of main and version commits, when every PR path has the same mode and blob at the approved head and at the new head (the merge delta touches none of the PR's own files) and the approval gate's own files (`scripts/ship/approval-carry.js`, `scripts/ship/merge-gate.js`, `scripts/story/route.js`) have equal hashes at both heads. The carry line names the merged-in files: up to 5, then `+n more`.
6. Anything else keeps today's refusal: a PR edit after the approval (also a subject-preserving one) on a gate-editing PR, a hand-resolved merge, a changed PR path, a rebase, a carry past 32 commits, an unreadable git fact. CI at the new head stays required; it is never carried (owner 21-12). When an agent and the main conversation run the same verb in the same second, both are refused and the main conversation retries (owner 21-12).
7. A story whose `link.branch` is not named by its own pattern (`<prefix>/<ref>-...`), has no `link.pr` and no `tests-written` or `built` fact on that branch is on a shared branch. `card brief` opens its own branch `branchName(story)` cut from origin/<base> (owner 21-12) with the story's spec files copied from the shared branch as the branch's first commit (`Spec: <title> (<ref>)`), and prints that branch in the brief.
8. `story set --branch` is accepted for a story on a shared branch (no `--force`, a log note records the old branch); any other story keeps `one story, one branch`.
9. `findSpecs` and `spec-ready` read a punch list's specs by heading id (`specSources(..., { punch: true })`); the planner, plan and next-list reads keep `isOpen` (a punch list stays in no plan).
10. `ship` with no story from the link, the PR number, the branch name or the title ref takes the story named by the heading of the spec files the branch adds, when exactly one story is named; a punch list counts. It records the `pr` and `shipped` facts as any ship does; none when the heading names two (owner 21-12).
11. Related stories (Part E): `story spec-ready <id>` and `story set <id>` on a main story run one script, no agent. It finds open stories related to the main by (a) a shared `## Touches` file: `planner.clashesOf(path, specs, opts)` over `specSources`, called per pair of paths; (b) the same words in title or Why: `learn-apply.js` `words` (4-letter-or-longer tokens) is exported, with a stop list (`story`, `spec`, `gaps`, `part`, `fix`, `workflow`, `trickster`, `with`, `that`, `when`) and a minimum of 3 shared words after the stop list; (c) the same track (the `track` field of the story store). It does not call `overlap.scan` (it makes gh calls). It prints ONE table in the spec Q&A round: `| story | why related (shared file / same words / same track) | proposed action (resolve duplicate / take in as part / leave) |`, at most 5 rows, strongest first (file, then words, then track). The orchestrator decides each action; the owner answers in that round. Readers: `status.specStories(list, plan)` and the store list.
12. An unattended run (`--unattended`) applies `resolve duplicate` only; `take in as part` and `leave` go in the return report. The duplicate close is a write: one closed duplicate, with a note naming the main, through the existing story close path; nothing else is written. A taken story joins the Parts table as a part row and counts toward the build items.
13. Owner 21-12: one PR, no split. With 10 build items `story spec-ready` prints `suggest: split into part PRs (10 build items, over 8)` (`SPLIT_ITEMS = 8`, a suggestion that never refuses); the answer is no split.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Part A: the hook tells the main conversation from an agent for lanes and plan edits | 2 |
| B | Part B: a verdict finds its branch and the refusal names the missing brief form | 2 |
| C | Part C: approvals survive a clean merge of main on a PR that edits the approval gate | 2 |
| D | Part D: a docs-branch story and a punch list find their branch, spec and PR | 2 |
| E | Part E: a main story's spec draft lists related open stories | 2 |

Build items: A1 `call-log.js`, `fact-guard.js`: log and match `lanes`, verb tier (1-2; first a failing batch reproduction) · A2 `lanes-cli.js`, `batch.js` refusal texts · B1 `agent-gates.js` `lateAt` (3) · B2 refusal text, `agents-status.js` (4) · C1 reproduce `carryOf` on a gate PR first, then the gate-file hash rule (5-6) · C2 `merge.js` lines, `docs/changes/gaps-run-21-12.md` · D1 `specs.js`, `spec-ready.js`, `ship/story.js` (9-10) · D2 `links.js`, `typed-set.js`, `cli-cards.js` (7-8) · E1 `related.js` (new glue, 11-12) · E2 `spec-ready.js`, `typed-set.js`, `spec-agree.js`, one line each in `rules/feature-spec.md` and `skills/orchestrate` (about 200 bytes each, net-zero, #1164 R10). Total 10: one PR (owner: no split).

Reuse: `callerAgent`, `liveHead`, `links.staleMerge`, `carryOf`, `specSources`, `branchName`, `planner.clashesOf`, `status.specStories`, `learn-apply.words`. New: `related.js`.

## Touches
| What | Files |
|---|---|
| A | `scripts/story/call-log.js`, `scripts/hooks/fact-guard.js`, `scripts/lanes/lanes-cli.js`, `scripts/story/batch.js` |
| B | `scripts/hooks/agent-gates.js`, `scripts/hooks/agents-status.js` |
| C | `scripts/ship/approval-carry.js`, `scripts/ship/merge.js`, `docs/checks.md` |
| D | `scripts/story/specs.js`, `spec-ready.js`, `links.js`, `typed-set.js`, `cli-cards.js`, `scripts/ship/story.js` |
| E | `scripts/story/related.js` (new), `spec-ready.js`, `typed-set.js`, `spec-agree.js` |
| Old tests | the tests that read the refusal texts, `samePr` and the carry (`story-facts-by-tool`, `batch-add-outside`, `one-pr`, `approval-carry*`, `design-probe-card`) |
| In flight | #1164 lands first (`links.js`) |

## Alternatives and non-goals
Not chosen: an environment token for the CLI (an agent can copy it); carrying CI or a subject-preserving edit; cutting the own branch from the docs branch. Not in scope: #1156's registry.

## Safety (A and C are security-relevant)
- A: only the harness `agent_id` decides; the narrow verb tier passes a main line only with no agent line of that verb in the window. A hook-blind call (`node -e`) has no own line: the window rule refuses it while an agent line is in the window, and it cannot borrow a main line. The hook refusal for agents and `TRICKSTER_AGENT` stay.
- C: the gate stays the base's code (`baseGate`); carry only over git's clean merges, equal PR blobs and equal gate-file hashes; every unreadable fact fails closed; `approvalCarry` switch stays.
- B, D, E change no gate; E writes only a closed duplicate when unattended.

## Design probe
Uncovered: a build gap: Not included.
General form: one caller log, one spec finder by heading, one carry rule.
Wins: no hand repairs for the seven gaps.
Cost: one big review of a hook and a merge gate (risky route).
Changeability: the verbs are one list in `call-log.js`; the gate-file list is `riskyHit`'s.

## Rollout
One PR (10 items); no config key or state change, no migration.

## Contract
Main may run `lanes --unapproved` and `story batch` while an agent runs; refusal texts of A and B change; the carry line names merged-in files; `card brief` may print a new branch; `set --branch` accepts a shared branch.

## Test plan
Journey `gaps-run-21-12` (`test/journeys/gaps-run-21-12.test.js`); red fails today, guard passes today:
- main with an agent running: `lanes --unapproved` red; `story batch` red only if A1's reproduction fails today
- agent still refused, same second both refused: guards
- late verdict with an older story's merged pr fact → recorded at the brief branch head (red); refusal names the card form (red)
- gate PR, clean merge: carries (the reproduction); differing gate-file hash: not carried (red); hand merge, PR edit, changed PR path, `approvalCarry` off: guards
- docs-branch story (red): `link.branch = docs/specs-21-12`, no pr, no tests-written or built fact, id not in the name; own-branch story as control → brief names `branchName`, first commit holds the spec
- `set --branch`: PR or own branch refused (guard), shared branch accepted (red)
- punch list spec found, `ship` links; two names link none (red)
- related table: shared file, 3 words, same track → at most 5 rows; none → no table; unattended closes duplicates only (red)
Rules (unit): `callerAgent` tier, `lateAt`, shared-branch predicate, gate-hash rule, `related.js` ranking, stop list and 5-row cap.
Test files: `test/journeys/gaps-run-21-12.test.js`, `test/unit/gaps-run-21-12.test.js`.

## Critique
Critic: spec-reviewer 21-12 at 768b7f8, 8 findings, all taken (owner pick on 3):
- 1 taken: Part C premise unproven; C1 is a reproduction first, the refusing rule is written in Status; the gate-file hash check is the new rule; C stays security.
- 2 taken: A1 starts with a failing reproduction of the batch refusal, dropped from value 2 if it does not reproduce; value 1 says agent_id is already logged, only lanes text and a matcher are new.
- 3 taken (owner: narrow): the verb tier needs a same-verb main line and a named reason the own text is unmatched; the threat model now says what a hook-blind call can and cannot do.
- 4 taken: Part B reuses `links.staleMerge`; `branchHead` is called first and its branch passed to `lateAt`.
- 5 taken: `words` exported with a stop list and a 3-word minimum, real signatures named, `overlap.scan` not called, Reuse says `related.js` is new, the duplicate close is a write.
- 6 taken: the cap sentence is gone from value 13; value 12 reworded.
- 7 taken: byte budget per rule file, net-zero, doc-growth limit named.
- 8 taken: guards separated from red tests; D has a fixture shape; C has a red test (differing gate-file hash).
Owner: agreed 21-12, values 6800ce7b, main 6e1bc5c04

## Status
Built 21-12 on `docs/a-gaps-run-21-12`, Parts A to E. Owner decided the five recommended answers and Part E. Build decisions:
- A2: same second, the latest main line is refused when an agent's matching line is within 1 s.
- C: new carry rule `2g` (equal `ls-tree` entries of the gate files); the rule that refused PR 569 was not found (C1 carries today).
- D: `links.sharedBranch`; `card brief` builds the own branch with git plumbing (`shared-branch.js`).
- E: same track = both in one active track of plan.json; duplicate = 80% of the shorter title's words shared and no step done.
- A (security review): the tier trusts only the hook's own `cut:true` mark on a main line (never the call's args), for lanes, batch, card brief, set, log, never with --force: an agent cannot borrow a main line. E: a duplicate shares 80% of both title word sets, 3+ words, no PR, agent, hold or step done. D: `ship` links a heading's story only if it is free.
