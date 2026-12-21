<!-- template: spec v4 -->
# Workflow gaps run 21-12: hook caller identity, verdict branches, approvals over clean merges, spec and branch links (#1142)

Goal: seven gaps met in the 21-12 runs stop costing hand repairs: the main conversation is no longer refused as "a subagent" while an agent runs, a late verdict is judged against its own branch, a clean merge of main keeps a gate-editing PR's approvals, and a story agreed on a shared docs branch or a punch list finds its spec, branch and PR.

Targets: none (no screen change).

Not included: a new story for any gap met during the build (a note on the gaps story instead), the resume registry of #1156, the other callers of `callerAgent`, any config key change.

One story, one branch, one PR (#1164): the parts are steps, one tests-first commit first, one card review and one security review (Parts A and C touch hooks and a merge gate: risky route). Owner 21-12: one PR, no split, although the size line (10 items, over 8) suggests one.

Main story: #1142 is the run's one main story and owns this spec (owner 21-12); the other stories below are folded in as parts, no new stories.

Stories folded in: #1146 and #1168 (Part A), #1145 and #1156 (Part B), #1142 (Part C), #1143 and #1144 (Part D), and the related-story finder (Part E, owner 21-12 Q&A).

## Root cause
| Part | Cause (read in the code 21-12) | Where |
|---|---|---|
| A | `callerAgent` decides by the logged command text. `trickster lanes --unapproved` is never logged (`storyText` has no `lanes`), so it has no own line and falls to the window rule: any unclaimed agent line in the last 30 s refuses. The batch verbs are logged and matched, but a call whose text did not match (cut at `CMD_MAX` 300, a `;` inside `--why`, a flag not in the log) falls to the same rule | `scripts/story/call-log.js` `callerAgent`, `matches`, `storyText`; `scripts/hooks/fact-guard.js:152` (the log call; identity is the harness's `agent_id`); `scripts/lanes/lanes-cli.js:35-36`; `scripts/story/batch.js:165` |
| B | `lateAt` takes the story's last non-forced `pr` fact whatever its state or branch; a resumed reviewer registered under an older story read that story's merged PR head and refused the true head. The refusal "the branch of its brief does not resolve" does not say that the brief lacks `Job card on story #N, branch B` | `scripts/hooks/agent-gates.js:78-93` `lateAt`, `:54-61` `branchHead`, `:122`; the pr fact holds `{ pr, branch }` (`scripts/ship/ship.js:191`) |
| C | Premise unproven. `carryOf` (`approval-carry.js:96-99`) compares each PR path's mode and blob at the approved and the new head and calls `keeps` only on the delta, so a clean merge-in that leaves the PR's files alone may already carry. Candidates for what refused PR 569 (read from the `not carried: <rule>` line in reproduction C1): a main change to a PR file that merged cleanly (path delta), the forced merge-in of `behind-ok.js:45`, a version-file path (`pathsOf`, `VERSION_FILES`). The spec records the rule found; the gate-file hash check (value 5) is the only certain new rule | `scripts/ship/approval-carry.js:22-28` `keeps`, `:76-122` `carryOf`, `atGate`; `scripts/ship/behind-ok.js:45` |
| D | `specSources` reads open stories only (`isOpen` drops a punch list, `planner.js:22`), so `spec-ready --agreed` says "no spec found" for a spec that names a punch list. A story agreed on `docs/specs-21-12` keeps it as `link.branch`; `card brief` prints that branch for the builder, `story set --branch` is refused by `samePr` ("one story, one branch"), and gates read the wrong head. `ship` links a story by link, branch name, PR number or title ref: a punch list branch has none of them | `scripts/story/specs.js:132`, `spec-ready.js:22-33` `findSpecs`; `scripts/story/cli-cards.js:101,118`; `scripts/story/links.js:13-19`, `typed-set.js:34-42`; `scripts/ship/story.js:25-31` |

## Use cases
- The owner types `trickster lanes --unapproved` while a reviewer runs → Spec value 1
- The main conversation runs `story batch add|order|remove` while two reviewers run → Spec value 1
- An agent runs the same commands → Spec value 2
- A resumed reviewer stays registered under an older story whose PR merged → Spec value 3
- A verdict is refused because the brief lacks the card line → Spec value 4
- PR edits `scripts/ship/approval-carry.js`; main moves; a clean merge-in lands → Spec value 5
- The same PR gets a hand edit or a conflicting merge-in → Spec value 6
- A story agreed on `docs/specs-21-12` has its builder start → Spec value 7
- `spec-ready --agreed` on a punch list that a spec names → Spec value 9
- `ship` of a punch list's branch → Spec value 10
- A main story is drafted or changed and other open stories touch the same files, words or track → Spec value 11
- An unattended run meets the same related stories → Spec value 12
- A fourth gap shows up during the build → Not included

## User journeys
First and daily:
- 1. a reviewer runs, 2. main runs `lanes --unapproved` → done. → test: gaps-run-21-12
- 1. a merged pr fact, 2. a resumed reviewer reports → recorded. → test: gaps-run-21-12
- 1. a gate PR, 2. clean merge, 3. `merge` → carried. → test: gaps-run-21-12
- 1. a docs-branch story, 2. builder starts → own branch. → test: gaps-run-21-12
- 1. a punch list spec, 2. `spec-ready`, 3. `ship` → linked. → test: gaps-run-21-12
- 1. a main's spec draft, 2. `spec-ready` → one related table. → test: gaps-run-21-12
Failure and recovery:
- an agent's `lanes --unapproved` or `story batch add` is refused as before, also when a main line of the same verb is in the window. → test: gaps-run-21-12
- a verdict whose brief lacks the card line is refused and the refusal names `Job card on story #N, branch B`. → test: gaps-run-21-12
- a gate PR with a hand edit after the approval, a hand-resolved merge, a changed PR file or a main change to a PR file: not carried, names the rule. → test: gaps-run-21-12
- `story set --branch` on a story with a PR, or on its own branch: refused as today. → test: gaps-run-21-12
Another person or machine:
- two callers, an agent and the main conversation, run the same verb in the same second: the agent is refused, the main conversation is also refused (nothing tells the lines apart; it retries). → test: gaps-run-21-12
- a story of another clone is not linked by a spec heading. → test: gaps-run-21-12
- an unattended run applies duplicates only and leaves the rest in the report. → test: gaps-run-21-12
Leaving and off:
- `approvalCarry` off: no carry, no new line. A story whose spec heading names two stories: not linked. → test: gaps-run-21-12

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

Build items: A1 `call-log.js` + `fact-guard.js` log `lanes --unapproved`, `matches` for it, the verb tier of `callerAgent` (values 1-2) · A2 `lanes-cli.js`, `batch.js` refusal text names the cause and the retry (agent: report the list; main: `trickster` again after the agent stops) · B1 `agent-gates.js` `lateAt` (value 3) · B2 `agent-gates.js:122` refusal and `agents-status.js` start text (value 4) · C1 reproduction first: run `carryOf` on a fixture gate PR (edits `scripts/ship/approval-carry.js`), read `not carried: <rule>`, write the rule that refused PR 569 in `## Status`; then `approval-carry.js` `carryOf` gate-file hash check and `atGate` files line (values 5-6; Part C stays security-relevant) · C2 `merge.js` printed lines, `docs/checks.md` or the merge doc line, `docs/changes/gaps-run-21-12.md` · D1 `specs.js` punch option, `spec-ready.js` `findSpecs`, `ship/story.js` spec-heading link (values 9-10) · D2 `links.js` shared-branch rule, `typed-set.js`, `cli-cards.js` brief and own branch (values 7-8). E1 `scripts/story/related.js` (new, only glue): the finder over `planner.clashesOf`, `specSources`, `learn-apply` words and the track field, returns at most 5 rows (values 11-12) · E2 (rule-text budget: about 200 bytes each added to `rules/feature-spec.md` and `skills/orchestrate/*`, 400 in all, the #1164 R10 allowance; the same bytes are removed from the `rules/feature-spec.md` Parts line and one `notice.md` sentence the table replaces; `docs/changes/gaps-run-21-12.md` and `docs/checks.md` stay inside the doc-growth limit) `spec-ready.js` and `typed-set.js` print the table, `spec-agree.js` unattended applies duplicates only, `skills/orchestrate` and `rules/feature-spec.md` one line each (net-zero size, #1164 R10). Total 10: one PR (owner 21-12: no split).

## Reuse
`callerAgent`, `matches`, `logCall`, `storyText` (A); `Facts.readFacts`, `liveHead`, `refOf`, `links.staleMerge` (B); `carryOf`, `pathsOf`, `versionParent`, `riskyHit`, `atGate` (C); `specSources`, `headingsOf`, `branchName`, `story-branch.open`, `movableLink`, `linkedStory` (D); `planner.clashesOf`, `specSources`, `status.specStories`, `learn-apply.words` (exported), the store readers (E: no second matcher). New: `scripts/story/related.js` (glue only: the ranking, the 5-row cap and the table text).

## Touches
| What | Files |
|---|---|
| A | `scripts/story/call-log.js`, `scripts/hooks/fact-guard.js`, `scripts/lanes/lanes-cli.js`, `scripts/story/batch.js`; callers of `callerAgent`: `cli-moves.js`, `reopen.js`, `spec-agree.js`, `look-shown.js`, `verdict.js`, `switches.js`, `traps.js`, `profile/cli.js`, `work/cli.js`, `codex/review.js`, `ship/away-merge.js`, `install/first-push.js`, `install/rtk.js` (they keep the window rule, only the verb tier is added) |
| B | `scripts/hooks/agent-gates.js`, `scripts/hooks/agents-status.js`, `review-gate.js` |
| C | `scripts/ship/approval-carry.js`, `scripts/ship/merge.js`, `scripts/ship/merge-gate.js` (read only) |
| D | `scripts/story/specs.js`, `spec-ready.js`, `links.js`, `typed-set.js`, `cli-cards.js`, `scripts/ship/story.js`, `scripts/ship/story-branch.js` |
| E | `scripts/story/related.js` (new glue), `spec-ready.js`, `typed-set.js`, `spec-agree.js`; reads `planner.js`, `overlap.js`, `status.js`; `skills/orchestrate/`, `rules/feature-spec.md` one line each |
| Tests | `test/journeys/gaps-run-21-12.test.js` (new) and its lane in `trickster.config.json` |
| Old tests | `test/journeys/story-facts-by-tool.test.js`, `batch-add-outside.test.js`, `guardrails-counting.test.js`, `guardrails-rounds.test.js`, `risky-approval.test.js`, `test/story/branch-link-move.test.js`, `test/journeys/one-pr.test.js` (the `samePr` text), `test/design-probe-card.test.js`, `test/design-probe-parts.test.js`, `test/codex/spec-ready-codex.test.js`, `test/unit/approval-carry.test.js`, `test/journeys/approval-carry-merge.test.js` |
| In flight | #1164 (`links.js`, `reopen.js`, `spec-parts.js`) lands first: Part D2 edits `links.js` after it; others none |
| Docs | `docs/changes/gaps-run-21-12.md` (new) |

## Alternatives and non-goals
- A: not chosen: an environment value or token the hook hands to the CLI (a hook cannot change a command's environment, and a value the agent can read is a value it can copy). The harness payload stays the only source.
- C: not chosen: carrying CI, or merging in a train. Not chosen: carrying a subject-preserving edit (docs, CHANGELOG) on a gate-editing PR.
- D: not chosen: cutting the own branch from the shared branch (it would bring the other stories' specs into the PR).
- Not in scope: #1156's resume registry, a new story for any gap, the unrelated callers of `callerAgent`, a change to a gate config key.

## Threat model (Parts A and C are security-relevant)
- A: only the harness's `agent_id` decides. The verb tier is narrow (value 2): it passes a main-conversation line only when no agent line of that verb is in the window and the call's own text is unmatched for a named reason; it is new reach, not "unchanged". A hook-blind agent call (`node -e`, a script that runs `trickster`) is not logged as a story or lanes text: it has no own line, so the window rule applies and refuses while any agent line is in the window; it can still pass when no agent line is in the 30 s window (the limit named in `call-log.js`, as today), and it can never pass by borrowing a main line, because the tier needs a line of that verb whose text matches the logged call and no agent line of that verb. The hook refusal for agents at `fact-guard.js:104` stays. `TRICKSTER_AGENT` still wins.
- C: the gate stays the base's code (`baseGate`); a PR cannot edit the rule that judges it. Carry only over git's own clean merges (rule 2c), equal PR blobs and equal gate-file hashes; fail closed on every unreadable fact; no config key weakened, `approvalCarry` switch stays.
- E reads the store and git only and writes nothing but a closed duplicate in an unattended run through the existing close path; no gate, config key or hook changes.
- B and D change no gate: B narrows which pr fact is read, D changes where a branch is named.

## Design probe
Screens: none.
Test: the journeys above.
Uncovered: a gap met during the build goes on the gaps story as a note (Not included).
General form: one caller log for every owner-only verb; one finder of specs by heading for story and punch list; one carry rule for every PR.
Wins: no hand repairs for the seven gaps; the main conversation sees the list before `approve --all`.
Cost: one big review of a hook and a merge gate; the risky route and the owner's seven-gap list guard it.
Changeability: the verbs are one list in `call-log.js`; the gate-file list is `riskyHit`'s; `MAX_CHAIN` stays 32.

## Rollout
One PR (10 items). No config key, no state format change, so no migration step. Old facts and logs read as before.

## Contract
`trickster lanes --unapproved` and `story batch ...` for the main conversation while an agent runs: accepted. Refusal texts of A (cause named) and B (the brief form named) change. The merge output gains the merged-in files in the carry line. `card brief` may print a new branch; `story set --branch` accepts a shared branch. No new flag or config key.

## Test plan
Journey `gaps-run-21-12` (`test/journeys/gaps-run-21-12.test.js`); red tests fail today, guards pass today and stay green:
- "main conversation, agent running" (red for `lanes`; red for `story batch` only if A1's reproduction fails today, else dropped): a logged agent line, then a main-conversation `lanes --unapproved` (and `story batch add|order|remove`) → output, not refused.
- "agent still refused" (guard): an agent's line of the same verb in the window → refused with the cause text.
- "same second" (guard): agent and main lines of one verb together → both refused.
- "late verdict, merged fact": a resumed reviewer, an older story's merged pr fact (other branch) → the verdict is recorded at the brief branch head, no live read of the merged PR.
- "refusal names the form": a brief without `Job card on story #N, branch B` → the refusal text names it; with a non-local branch the second text.
- "carry over clean merge, gate PR" (the reproduction; red only if it fails today): a fixture PR editing `scripts/ship/approval-carry.js`, main moves, clean merge-in → `approval carried` lines for card and security, merged files listed (5 then `+n more`).
- "carry refused": hand-resolved merge, a PR edit after approval, a changed PR path, `approvalCarry` off → `not carried: <rule>` (guards); a differing gate-file hash on a gate PR with a clean merge-in → `not carried` (red today: the hash rule is new).
- "docs-branch story gets its own branch" (red). Fixture: a story with `link.branch = docs/specs-21-12`, no `link.pr`, no `tests-written` or `built` fact, whose id is not in the branch name (shared); a second story with `link.branch = feature/a-<id>-x` (own: not shared); the docs branch holds a spec headed `# Title (#<id>)`. Brief names `branchName`, its first commit holds that spec, the link moved with a note.
- "set --branch refused" (guard) and "set --branch on a shared branch" (red): a story with a PR or its own branch → refused as today; a shared-branch story → accepted with a note.
- "punch list spec and ship": a spec headed with a punch list id → `findSpecs` finds it, `spec-ready --agreed` passes; `ship` links the PR; a heading naming two stories links none.
- "related stories table" (red): a main with a shared Touches file, 3 shared words after the stop list and the same track → one table, at most 5 rows, strongest first, actions named; none related → no table; `--unattended` closes duplicates only (one closed duplicate, one note).
Rules (unit tests): `related.js` ranking, the stop list, the 3-word minimum and the 5-row cap, the exported `words`, `callerAgent` verb tier, `lateAt`, the shared-branch predicate, the carry gate-edit rule.
Test files: `test/journeys/gaps-run-21-12.test.js`, `test/unit/gaps-run-21-12.test.js`. Old tests updated as listed in Touches.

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
Built 21-12 on `docs/a-gaps-run-21-12`, Parts A to E, one commit each. Owner decided 21-12: the five recommended answers (Spec values 5, 6, 7, 2, 10) and Part E. Build decisions (main conversation 21-12):
- A2 texts: lanes `... report the list. Main conversation: an agent's call is in the last 30 s, run it again after the agent stops`; batch `... (agent: report the list; main conversation: an agent's call is in the last 30 s, run it again after the agent stops)`. Same second: the latest main line is refused when an agent's matching line is within 1 s (`callerAgent` twin rule).
- B: a pr fact is skipped when a later `merged` or `closed` fact of the story follows it, when `links.staleMerge` says so, or when its branch is not the brief's.
- C: the new carry rule id is `2g` (a gate-editing PR: `scripts/ship/approval-carry.js`, `merge-gate.js`, `scripts/story/route.js` must have equal `ls-tree` entries at the approved and the new head). Rule that refused PR 569: not found (reproduction C1 carries today; `behind-ok.js:45` forces a merge-in only when main changed a risky file, no `not carried:` line of PR 569 was read).
- D: a story is on a shared branch by `links.sharedBranch`; `card brief` builds its own branch with git plumbing (`shared-branch.js`), then `typedSet` moves the link with a note.
- E: same track = both ids in one active track of plan.json; `resolve duplicate` = at least 80% of the shorter title's words (after the stop list) shared, and the other story has no step done (the main story is never closed).
