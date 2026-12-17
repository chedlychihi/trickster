<!-- template: spec v4 -->
# Tracks, plan and batch are kept by script, and no story lives outside them (#1005)

Goal: the owner's model holds by itself. A track is an epic. Every story, an idea too, has a track. The plan is the goal with its
ordered steps; every story that is specced or worked on is in it. A batch is the part of the plan one session works, attended or
unattended. An idea is a story that has no spec yet. Nothing in this chain is kept by hand or by an agent turn: scripts place, move
and close stories, and a check names any story that slipped out. Owner 17-12: "there should be no story with no track, worked on
not in plan or batch, otherwise the system doesnt make sens"; "maintained fully by the orchestrator automated (mostly not with tokens)".

## Root cause
Placement is a chat step: `story idea` takes no track, `story track move` is a main-conversation call after an owner answer, goal steps
are typed by hand (`story status step add`), `story batch set` takes only open stories, and `trickster merge` leaves the story at "waiting
merge" until `story done` is run. Today's workflow stories (#996-#998, #1001, #1002, #1004) sat outside the plan until the owner noticed.

## Behaviour
1. **Track at filing.** `story idea`, `story new` and a part row take a track. A part inherits its parent's. Otherwise the files the story
   names choose the track by the config's track map (a track lists path globs and words). With no match the call is refused and prints the
   track list; the caller adds `--track <n|name>`. No story exists without a track. Existing stories without one are placed by a one-time
   migration (parent's track, else the map, else the track `Unsorted`, which exists only for this and shows in the drift check).
2. **Plan step by script.** At spec-ready the story joins the stored step of its track; a track with no step gets one named from the track, added
   by the script. A merged story stays counted under its step. The 12-step stored limit holds: past it the script folds the oldest finished
   steps into one `Done` line. The owner renames, merges and orders steps as today (`story status step …`).
3. **Batch.** The script proposes the batch at session start: the next plan stories that fit the profile (length, in-flight cap, night size).
   The owner chooses: take the proposal, continue the plan, start another plan, or name other work. Starting a builder or test-writer for a
   story outside the open batch is refused with the one command or chat word that adds it. So work outside the plan is always a visible,
   chosen act.
4. **Merge and done by script.** `trickster merge` records the merged fact, sets the story done, moves its part row, clears the in-flight
   slot and updates the goal step and track counts. `story catch-up` repairs a merge done outside it.
5. **Drift check.** `trickster story status`, session start and the dashboard name any open story with no track, no step (when specced) or
   outside the batch while an agent works on it. Each line says the one command that fixes it. Zero lines is the normal case.
6. **No tokens.** All of 1 to 5 are scripts and hooks. An agent turn is spent only on a choice that needs the owner: a track no rule finds, a
   batch choice, a renamed step.

## Use cases
- File an idea from a hand-off: the call needs a track; the map finds one from the files it names; else the caller picks. -> Spec value 1
- Split a story into parts: each part lands in the parent's track and step. -> Spec value 2
- Spec-ready: the story appears under its track's step in the plan view without a command. -> Spec value 4
- Start of an unattended night: the script proposes the batch; the owner takes it or names another; an agent for a story outside it is refused. -> Spec value 5
- A merge: the story is done and the plan view shows it merged in the same second. -> Spec value 7
- A new workflow story outside any track: the filing call refuses; nothing silent. -> Spec value 1
- Work the owner wants outside the plan: one chosen command adds it to the batch and the plan, with a reason in the log. -> Spec value 6

## User journeys
First and daily: file, spec-ready, batch proposal, build, merge, and the view moves by itself.
Failure and recovery: a merge outside the command (a GitHub merge) leaves the story open; `story catch-up` and the drift check name it.
Another person or machine: plan and batch state are per clone in `plan.json`; a second clone reads the same story list and sees the same drift lines.
Leaving and off: an unattended run keeps to the chosen batch; a story outside it waits in the Needs-you list, never starts.

## Spec values
1. A track is required on creation of any story; refused without it, never defaulted silently.
2. Part inherits parent's track and step; no question.
3. The track map is config (`tracks.<n>.paths`, `.words`), a per-project setting, not code.
4. Goal steps stay stored in `plan.json`; the script writes only the steps it names (a step with `auto: true`), never one the owner wrote.
5. Batch proposal is a computed list, never written until the owner answers.
6. The in-batch check applies to builder, test-writer and card-save starts only; reading, specs and reviews are never held.
7. Drift lines are read-only output; no check blocks on them except value 6.

## Parts
| Part | One concern |
| --- | --- |
| A | Track required at filing, the map, the migration |
| B | Plan step by script at spec-ready, the stored-step limit |
| C | Batch proposal and the outside-batch refusal |
| D | Merge sets done, drift check in status and dashboard |

## Touches
scripts/story/cli.js and cli-inbox.js (filing), scripts/story/tracks.js, goal-steps.js, batch code, scripts/merge (the done step),
scripts/hooks (the outside-batch refusal), scripts/story/status.js (drift lines), trickster.config.json (track map), the migration step.

## Alternatives and non-goals
Guessing a track by model: no (a script map or a question). One flat plan without tracks: no. A hard block on drift: no, only value 6.
Threat model: a sloppy agent, not an attacker; only the main conversation changes the map, steps and batch.

## Design probe
Uncovered: a story whose files match two tracks (first track in order wins, named in the output); a track retired with open stories.
General form: placement is derived from facts already recorded (parent, files, spec state, merge); the owner only chooses.
Wins: the plan view is true without agent turns; no story is worked unseen.
Cost: a filing call needs a track; one more refusal.
Changeability: the map is config; the rules live in one `placement.js`.

## Rollout
Part A first with the migration, so B to D find every story placed. Each part its own PR.

## Contract
New flag `--track <n|name>` on `story idea` and `story new`; new config key `tracks.<n>.paths` and `.words`; a migration step for
trackless stories; the outside-batch refusal text; drift lines in `story status`. A config or state format change: its `migrations.js` step.

## Test plan
Journeys: file with and without a track; a part inherits; spec-ready adds the step; batch refusal and its adding command; merge sets done; drift lines for each gap.
Rule tests: the map and its tie; the 12-step fold; migration idempotent; `Unsorted` only from the migration.

## Critique

## Status
Drafted 17-12. Owner answers so far: track required at filing, refuse until placed; plan step from the track's step, else a new one; batch proposed by script, owner chooses, outside work refused until added. Next: critic, then lifecycle and edge-case rounds.
