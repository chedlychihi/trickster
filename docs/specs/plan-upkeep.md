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
6. **Lows and corrections filed by script.** A reviewer's verdict line carries its lows (`low: <file>: <text>`); `trickster verdict` files each as a note on the punch-list story of the story's track (`story log <punch> --kind note "#<id>: <text>"`), one line each, no duplicates. A correction logged for the retro or a problem the merge met is a retro entry written by the script that met it. The night hand-off lists the open notes and entries by count and file; it is generated, not typed. `story notes --for` keeps offering a note at the next spec on the same file.
7. **No tokens.** 1 to 6 are scripts and hooks. An agent turn is spent only where the owner chooses: a track the map and parent do not give,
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
5b. One shared `batchRefusal(store, item)` beside `gateRefusal` (scripts/story/cards.js) holds the check and its exemption table. It is called by `startGates` for a builder and test-writer start, and by the Codex job command (scripts/codex/jobs.js), which is how Codex builds start (there is no `codex` agent); same refusal text, same exemptions. It is not called from the recover path of a stop or resume, so a story taken out of the batch mid-run keeps its stop facts.
5c. A subagent's shell does not set `TRICKSTER_AGENT`: `batch add` and `card brief --outside` refuse when `env.TRICKSTER_AGENT || caller()` (the call log). The fact-guard refuses both in text for a subagent (a plain `card brief` stays allowed), and call-log `storyText`/`matches` know both commands, so the main conversation's own call right after an agent shell call is not refused by the window rule.
5d. The `--outside` note is a structured field of the story that `story log` cannot set (a free-text `story log <id> --kind note "outside the batch: x"` admits nothing), written by `card brief --outside --why` only after the brief's own refusals pass. The hook counts it only when its time is at or after the open batch's `at`, so a note of an earlier batch admits nothing. The open-PR exemption reads the clone's own non-forced `pr` fact whose branch is the story's branch, never live gh and never a bare `story set --pr`.
7. `trickster merge` ends with `story watch --once` for its PR; the drift check never blocks.
8. A low is filed once per file and text; a verdict without a `low:` line files nothing; a note is never filed by a subagent's own shell call (`verdict` is the only writer).
8a. A subagent's punch-list note is refused when `env.TRICKSTER_AGENT || caller()`, and the fact-guard refuses it in text. Call-log `storyText`/`matches` know `story log <id> --kind note <text>`, comparing id, kind and text, only for punch-list targets, so an agent call just before never refuses the main conversation's own punch note. Notes on other stories stay allowed.
8b. Lows are filed only after `judge` records the verdict; a refused verdict files nothing.
8c. `--sha` comes before any `--low`, so a low holding `|` or `&` still records the verdict (the call log's verdict text is cut at those and at 300 characters).
8d. Every `--low` is validated before `judge`: one line, `<file>: <text>`, a repo-relative forward-slash path (not absolute, no `..`, no space), control and bidi characters stripped, length and count capped.
8e. The note text is `<file>: <text>` with `from` the story's id. A low is not filed when the same (file, text) is an open note of any punch list.
8f. The list, from this clone's own stories only: the lowest-id not-done story titled "Punch list: <track>" in the story's (or its parent's) track, else an open unplaced one, which is placed, else a new one; a done one is never reused. No track: General's. A full track or the 60-story limit leaves it unfiled, never a failure. The "slow and flaky" list is never a target. Find or create, dedupe and append are one `store.change`. A card ref with another clone's letter files nothing. A filing failure prints the lows and exits 0.
8g. The hand-off's note list (file and count only) is computed at print time, never stored in `session.json`.
8h. The reviewer agents' text no longer says the orchestrator keeps the punch list (`agents/card-reviewer.md`).

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | Track at filing: map, General track, migration | 4 |
| B | Batch add and the outside-batch refusal with its exemptions | 3 |
| C | Merge ends with the repair, and the drift lines | 3 |
| D | Lows and corrections filed by script | 3 |

## Touches
Part A: scripts/story/cli-inbox.js (idea), cli.js (`add`), tracks.js, plan-computed.js, a new placement.js, scripts/lib/migrations.js, scripts/checks/doctor.js (the placement line), config format.
Part B: scripts/story/cli-cards.js (`batch add`, `card brief --outside`), scripts/story/cards.js (`batchRefusal`), scripts/hooks/agents-status-recover.js (`startGates`), scripts/codex/jobs.js, scripts/hooks/fact-guard.js, scripts/story/call-log.js, the brief reader `storyIn`.
Part C: scripts/ship/merge.js, scripts/story/status-print.js, orchestrate.js, the dashboard's status source.
Part D: scripts/story/verdict.js, scripts/story/list-notes.js, the reviewer agents' report format, scripts/story/retro-log.js, scripts/story/call-log.js, scripts/hooks/fact-guard.js, the hand-off writer.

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
New: `--track <id|name>` on `story idea` and `story add`; `story batch add <id> --why`; `--outside --why` on a builder, test-writer or codex start; The `low:` line of a verdict; the hand-off's generated lists.
config `tracks.<id>.paths` and `.words`; the drift-line texts; the refusal text with the `batch add` command; one migration step.

## Test plan
Journeys: file as main conversation (match, tie, no match refused) and as an agent (`General`); a part inherits; the batch refusal and `batch add`; each exemption (ship-blocker, hotfix, fix round, `--outside`); no batch open; merge ends with the repair; each drift line.
Rule tests: one store change for filing and placing (a crash between leaves nothing half placed); the migration idempotent, at 61 stories and 9 tracks; a map entry for a retired track; a foreign clone's story is not judged; an agent cannot run `batch add` or `--outside`. A verdict with two lows files two notes once; a repeat files none; a subagent cannot write a note directly; the hand-off counts match the lists.

## Critique
Critic (spec-reviewer, 56448f70), 8 findings, all taken:
- 1 taken: Behaviour 4 is only the repair call at the merge's end; `catch-up` is another command.
- 2 taken: no stored step table; the plan stays computed (#981).
- 3 taken: the planner's proposal reused, `General` used, `batch add` in the Contract, journeys corrected.
- 4 taken: an agent's call files into `General`; `story add`; hotfix exempt.
- 5 taken: map keyed by id, overflow to `unfiled`, tie and word rules in value 3, `doctor` names stale entries.
- 6 taken: one store change; a foreign clone's stories are not judged.
- 7 taken: value 6 and the journeys carry the exemptions and the no-batch case.
- 8 taken: Touches, Contract, a threat-model line and the missing tests added.
Owner answers 17-12: track required at filing (refuse until placed; an agent's call files into `General`); batch proposed by script, owner chooses, outside work refused until added; exemptions: ship-blocker, hotfix, fix round of an open PR, `--outside`; scope cut to the real gaps.
Owner: agreed 17-12, values 96930efe, main f6e083cb8

## Status
Spec rewritten 17-12 after the critic and the owner's second round. Next: the owner's last round (lifecycle and screens: the drift line wording and where the dashboard shows it), then `story spec-ready`.

Part B (#1006), decision of 17-12 (main conversation; the spec left it open): `--outside --why "<reason>"` is given to `story card brief <id>`, run by the main conversation only; it logs a note the hook reads. A subagent cannot use it. Tests first: 370ea22a2e6238770d6f9589dfdc2d38150606da

Part B security spec pass (decision 17-12): Spec values 5b-5d added (shared `batchRefusal` incl. the Codex job command, call-log caller for `batch add` and `--outside`, structured `--outside` field bound to the batch, open-PR exemption from own facts); Touches of part B extended; tests: second Tests-first commit on #1006.

Part C (#1007): the drift-line wording and the dashboard strip shape were left open; tests pin the spec's own words and a Needs-you row of kind "drift". Tests first: a3f31b69

Part C (#1007), spec pass decisions of 17-12: the merge repair is scoped to the merged PR (a story whose other PR was merged by hand is left to the drift line); a failed repair leaves the merge at exit 0, keeps the tag, pin and cleanup steps, and prints `trickster story watch --once`; with no open batch the outside-batch line names `story batch set <name> <id>`, with one `story batch add <id> --why`; drift reads store.read().items only (a foreign entry is not judged) and the stored stage decides merged-not-done; merged wins over outside-batch. Tests first: a3f31b69, then the security and isolation tests.

Part D (#1008), owner decisions of 18-12 (the spec left them open; all recommended answers taken): (1) lows reach the command as a repeatable `trickster verdict --low "<file>: <text>"`; (2) `story handoff session` prints the generated list of open notes; (3) the no-subagent rule covers punch-list notes only; (4) `verdict` creates "Punch list: <track>" when the story's track has none; (5) no new retro entries beyond those the scripts write today; (6) a low matching a closed note is filed again. Tests first: 26fd01acc44943b246d293686a7bc692f2e93231, then the creation and closed-note tests.

Part D (#1008), spec passes of 18-12 (main conversation): values 8a-8h added, Touches extended (call-log.js, fact-guard.js); tests: a third Tests-first commit on #1008.

Part A (#1005): placement at filing, the map and the format 18 migration. Tests first: 8c55a95b68f68625c5a82504560551f22c3e5fca
