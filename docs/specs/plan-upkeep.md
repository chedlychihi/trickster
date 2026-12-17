<!-- template: spec v4 -->
# Tracks, plan and batch are kept by script, and no story lives outside them (#1005)

Goal: the owner's model holds by itself. A track is an epic. Every story, an idea too, has a track. The plan is the goal with its
ordered steps; every specced or worked-on story is in it (the plan is computed from the tracks, #981). A batch is the part of the
plan one session works, attended or unattended. An idea is a story that has no spec yet. Nothing in this chain is kept by hand or by
an agent turn: scripts place and close stories, and a check names any story that slipped out. Owner 17-12: "there should be no story
with no track, worked on not in plan or batch, otherwise the system doesnt make sens"; "maintained fully by the orchestrator
automated (mostly not with tokens)".

## Root cause
Placement is a chat step. `story idea` and `story add` take no track; `story track move` is a main-conversation call after an owner
answer, so today's workflow stories (#996-#998, #1001, #1002, #1004) sat outside the plan until the owner noticed. The batch only changes
through `story batch set` (open stories, replaces the whole batch) and nothing stops a builder starting outside it. After `trickster
merge` the story stayed at "waiting merge" (PR 514, 17-12) until `story done` was run by hand: the merge does not run the repair that
`story watch --once` already does.

## Behaviour
1. **Track at filing.** `story idea` and `story add` place the story in the same store change that creates it (no second write). The track is,
   in order: the parent's (a part); `--track <id|name>`; the track map (value 3); else, for a call by an agent, the track `General`
   (`plan-computed.js` already files trackless stories there, so `Unsorted` is not a second name); else, for the main conversation, the call is
   refused and prints the track list. A story never exists without a track. A one-time migration places the open trackless stories by the
   same order; the ones the 60-story track limit cannot take go to the existing `unfiled` overflow, never dropped.
2. **Plan.** The plan stays computed from the tracks (#981): a story with a track is in it. No new stored step, no step table, no
   `auto` field. The owner's typed steps stay as today.
3. **Batch.** The proposal stays the planner's (`planner.js`, `spec-aware-planner.md`); the owner chooses (take it, continue the plan, start
   another, or other work). New: `story batch add <id> --why "<reason>"` (main conversation) adds one open story to the open batch and logs
   the reason. Starting a builder, test-writer or codex job for a story outside the open batch is refused with that command.
   Exempt, never held: a story tagged `ship-blocker`; the `hotfix` kind; a fix round of a story whose PR is open; a start the owner chose with
   `--outside --why "<reason>"` (logged). Reviews, specs and reading are never held. With no open batch the check is off and only the drift
   line shows. `batch.newStoriesPerSession` keeps its meaning (new stories per session) and is read first.
4. **Merge repairs at its end.** `trickster merge` runs `story watch --once` for the merged PR as its last step, so the story is done, its
   part row moved and its slot free in the same call. A merge done on GitHub is repaired by the watcher as today; the drift check names one
   that is not (`orchestrate`'s "merged, not moved", fix `story watch --once`).
5. **Drift check.** `story status`, session start, the dashboard Needs-you strip and the night report print one line per gap of this clone's own stories: no track (`General`
   counts as placed but is listed as "in General": re-home it in triage), specced but not in the plan, worked on outside the batch, merged but
   not done. Each line names its one fix command. Zero lines is the normal case. Stories of another clone are not judged (ids are clone-local).
6. **No tokens.** 1 to 5 are scripts and hooks. An agent turn is spent only where the owner chooses: a track the map and parent do not give,
   a batch, an `--outside` start.

## Use cases
- A reviewer's finding becomes an idea by an agent; no track matches. It files into `General`, the drift line lists it. -> Spec value 1
- The main conversation files an idea naming `scripts/hooks/x.js`; the map gives track 4. -> Spec value 3
- A story is split into parts; each part lands in the parent's track. -> Spec value 2
- The main conversation files with no map match and no `--track`: refused with the list. -> Spec value 1
- Start of an unattended night: the planner proposes, the owner takes it; a builder for a story outside it is refused. -> Spec value 5
- A hotfix, a ship-blocker or a fix round starts outside the batch without a question. -> Spec value 6
- The owner adds one story to the batch mid-session with a reason. -> Spec value 5
- `trickster merge` finishes: the story is done and the next story starts without a manual command. -> Spec value 7
- A story is worked on in an attended session with no batch open: no refusal, one drift line. -> Spec value 6

## User journeys
First and daily: file, spec-ready, the planner's batch, build, merge; the plan view moves with no command.
Failure and recovery: a merge made on GitHub or a crash between steps: the watcher repairs it; if not, the drift line names `story watch --once`.
Another person or machine: plan and batch are per clone; a second clone judges only its own stories.
Leaving and off: an unattended run keeps to the batch; a refused start waits in the Needs-you list with its `batch add` line; the owner
answers in chat and the next turn resumes it. With no batch the check is off.

## Spec values
1. Filing places the story in the same store change; no story exists without a track. Order: parent, `--track`, the map, `General` (agent call) or refusal (main conversation).
2. A part inherits its parent's track without a question.
3. The map is config, keyed by track id (the printed number shifts when a track retires): `tracks.<id>.paths` (globs of the files a spec or idea names) and `.words` (whole words in the title). Two matches: the first track in track order wins and the output names both. A map entry for a missing or retired track is ignored and named once by `doctor`.
4. The migration is idempotent; at more than 60 stories or 9 tracks it files the overflow to `unfiled`; a test covers both limits.
5. `story batch add <id> --why` is the only way into an open batch besides `batch set`; `--outside` is the only way to start outside it.
6. The outside-batch check applies to builder, test-writer and codex starts only; exempt: `ship-blocker` tag, `hotfix` kind, a fix round of a story with an open PR, `--outside --why`. No open batch: check off.
7. `trickster merge` ends with `story watch --once` for its PR; the drift check never blocks.

## Parts
| Part | One concern |
| --- | --- |
| A | Track at filing: the placing store change, the map, `General` for agents, the migration |
| B | Batch add and the outside-batch refusal with its exemptions |
| C | Merge ends with the repair, and the drift lines |

## Touches
Part A: scripts/story/cli-inbox.js (idea), cli.js (`add`), tracks.js, plan-computed.js, a new placement.js, scripts/lib/migrations.js, config format.
Part B: scripts/story/cli-cards.js (`batch add`), scripts/hooks/agent-gates.js, the brief reader `storyIn`.
Part C: scripts/ship/merge.js, scripts/story/status-print.js, orchestrate.js, the dashboard's status source.

## Alternatives and non-goals
A stored step per track: no, the computed plan has it (#981). A second batch proposal: no, the planner's. Merge-sets-done as new state: no, the
stage is derived; only the repair call is added. Guessing a track by model: no.
Threat model: a sloppy agent, not an attacker. Bug classes: a hotfix locked out by the batch check (exempt); an agent choosing a track (it
cannot: `General`); a crafted brief naming a story outside the batch (the hook reads the story id it already reads; a wrong id is refused or
exempt by the same table); a crash between filing and placing (one store change).

## Design probe
Uncovered: a story whose files match two tracks (value 3); a track retired with open stories (the map ignores it, `doctor` names it).
General form: placement and closing are derived from facts already recorded (parent, files, PR, merge); the owner only chooses.
Wins: the plan view is true without agent turns; work outside the plan is a visible, chosen act.
Cost: a main-conversation filing without a match is refused once.
Changeability: the map is config; the rules live in one placement.js and one exemption table.

## Rollout
Part A first with the migration, so B and C find every story placed. A config format change: its migrations.js step with its test, and this repo's trickster.config.json migrated in the same PR.

## Contract
New: `--track <id|name>` on `story idea` and `story add`; `story batch add <id> --why`; `--outside --why` on a builder, test-writer or codex start;
config `tracks.<id>.paths` and `.words`; the drift-line texts; the refusal text with the `batch add` command; one migration step.

## Test plan
Journeys: file as main conversation (match, tie, no match refused) and as an agent (`General`); a part inherits; the batch refusal and `batch add`; each exemption (ship-blocker, hotfix, fix round, `--outside`); no batch open; merge ends with the repair; each drift line.
Rule tests: one store change for filing and placing (a crash between leaves nothing half placed); the migration idempotent, at 61 stories and 9 tracks; a map entry for a retired track; a foreign clone's story is not judged; an agent cannot run `batch add` or `--outside`.

## Critique
Critic (spec-reviewer, 56448f70), 8 findings, all taken:
1. Merge-sets-done mostly exists (stage derived, watcher, `orchestrate` "merged, not moved"); `catch-up` is a different command. Taken: Behaviour 4 is only the repair call at the merge's end.
2. A stored step per track duplicates the computed plan (#981) and has no schema. Taken: Part B dropped, Behaviour 2 says the plan stays computed.
3. A batch proposal exists (planner); `Unsorted` is `General`; `batch add` is missing; the batch lives in the story list. Taken: planner reused, `General` used, `batch add` in the Contract, journeys corrected.
4. Agents file ideas and may not touch tracks; `story new` is `story add`; kinds missing. Taken: agent call files into `General`; command names fixed; hotfix exempt.
5. Track limits (9 active, 60 stories), numbering shifts, retired tracks, undefined word match, no expiry. Taken: map keyed by id, overflow to `unfiled`, tie and word rules in value 3, `doctor` names stale entries; `General` is listed, never expires silently.
6. Two writes and per-clone state. Taken: one store change; foreign stories not judged.
7. Outside-batch holes (blocker, hotfix, fix round, no batch, unattended wait). Taken: value 6 and the journeys.
8. Touches, Contract, threat model, tests incomplete. Taken.
Owner answers 17-12: track required at filing (refuse until placed; an agent's call files into `General`); batch proposed by script, owner chooses, outside work refused until added; exemptions: ship-blocker, hotfix, fix round of an open PR, `--outside`; scope cut to the real gaps.

## Status
Spec rewritten 17-12 after the critic and the owner's second round. Next: the owner's last round (lifecycle and screens: the drift line wording and where the dashboard shows it), then `story spec-ready`.
