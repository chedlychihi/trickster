<!-- template: spec -->
# Story model: the update, the clean start, the size (#689)

Part of `story-model.md`.

## Spec values

Every section below, up to the Test plan.

## Any project

| Project | What holds |
|---|---|
| Without GitHub | Status reads git only. A branch merged into the main branch is Done; a squashed one cannot be recognised, so its story asks once for the commit. Checks and review come from trickster's own records |
| GitHub not reachable | The last known status with its age; nothing moves back |
| Two clones | Each keeps its own list and its own line, as today; the other clone's merged stories show read only. One shared line would need a shared store: not included |
| New project | One list, no track, no line. Without a line the whole list counts as "next" |
| Own stages, own kinds | Stay as config extensions |
| Updating from today's format | Next section |

Not proven: a merge without GitHub was only read, not run. `trickster merge` reads the PR through GitHub, so such a project merges in git by hand.

## The update (format change)

The update converts, it never judges: no entry is dropped by it.

| Today | After the update |
|---|---|
| Open batch in its order | the top of the list; the line under its last open story; the batch's goal is the line's sentence |
| Other open stories | below the line: track by track, in today's order |
| Track lists in `plan.json` | the field on each story |
| Main with open parts, no merged PR | one story; parts without a branch become its checklist, parts with one stay stories |
| Main with a merged PR of its own or merged parts | ended as merged; its open parts are stories in its track |
| Main that only groups | ended: "was a theme, see track <name>"; no new track is made by itself |
| Punch notes | stay on their closed list as text; the clean start asks about them |
| Closed entries | unchanged, plus "was part of" |
| Running work | keeps number, branch, PR, card and agents |

**Way back:** the update already saves the whole state folder first and puts it back if a step fails. Going back by hand later restores that copy; stories written after the update must then be entered again, and the newer folder is kept beside it.

## The clean start

1. `trickster` writes one table: entry, proposal (keep, idea, fold, drop), reason, proof.
2. "Already built" needs proof: a file and an exact line on the main branch, else the proposal is keep (the rule of #1151).
3. The user says yes to all, to all but some, or no. Before that nothing changes.
4. Every end keeps its reason, and one undo takes the whole round back.

It is offered once after the update, in each project. Without it the list works, only fuller.

### Trial sort of the 91 open entries

By title, details, steps and holds; **not** checked against the code. #1151 did check code on 22-12: of 98 open stories 17 were finished or double and 32 partly done, so more may end than shown here.

| Proposal | Count | Which |
|---|---|---|
| Keep: has a branch, spec or build now | 13 | this one, 829, 965, 982, 1010, 1086, 1101, 1151, 1174, 1178, 1181, 1184, 1189 |
| Keep as a story | 11 | 25, 233, 451, 630, 743, 967, 1137, 1147, 1162, 1163, 1186 |
| Idea | 33 | 261, 327, 426, 632, 695, 709, 716, 766, 779, 796, 814, 816, 848, 851, 852, 879, 882, 927, 930, 933, 963, 975, 976, 999, 1038, 1043, 1106, 1109, 1124, 1130, 1182, 1188, 1190 |
| Fold into another | 17 | 256, 403, 693, 832, 856, 970, 1018, 1026, 1078, 1128, 1131, 1132, 1133, 1138, 1157, 1167, 1187 |
| End: a theme, its open parts live on | 5 | 20, 34, 64, 84, 1121 |
| End: small-find lists (392 finds, question 4) | 10 | 810, 1029, 1068, 1076, 1077, 1079, 1112, 1114, 1120, 1176 |
| Drop | 2 | 349, 1119 |

After it: **24 stories and 33 ideas** instead of 91 entries.

| Example | Proposal | Reason |
|---|---|---|
| A screen story keeps its own pictures (#1086) | keep, above the line | being built |
| Board: one column per stage (#965) | keep, right below this model | needs one order and one status |
| Checks page look (#1018) | fold into Story window and Checks page (#1186) | #1186's text already takes it in |
| Start hook caps agents at the mode's slots (#403) | fold into Agent models and effort (#1101) | its part B is "how many at once" |
| Tracks can be reordered (#1131) | fold into Workflow gaps run 23-12 (#1189) | built there; one order replaces it later |
| Test suite clean-up (#64) | end as merged | PR merged; part D (#1137) goes on alone, with part E (#1138) in its checklist |
| Orchestrator guardrails (#84) | end: theme | its 11 open steps are read first; real ones become ideas |
| Small fixes in one gaps PR per run (#1157) | fold into Scripts do the mechanical steps (#967) | gaps runs go; "one command runs review to merge" is still wanted |
| Cards naming only a root file are refused (#779) | idea | one small fault, nobody plans it |
| Session problems 20-12 (#1119) | drop | empty entry |

## Size (by reading; not measured by a build)

`scripts/story` today: 140 files, about 13,800 lines.

| Out of `scripts/story` | Lines |
|---|---|
| Batch, computed plan, goal steps, next list (`batch`, `plan-computed`, `goal-steps`, `next-list`) | 470 |
| Triage and sweep (`triage-pass`, `triage-state`, `triage-proofs`, `sweep`, `sweep-apply`) | 720 |
| Punch lists (`list-notes`, `related`, most of `verdict-lows`) | 330 |
| Two-file track placement (`placement`, `drift`, `criteria`, most of `tracks`) | 360 |
| Main stories and parts (`upkeep`, `parent-repair`, parts of `mains`, `spec-parts`, `links`) | 320 |
| Ranking (`planner`; clash and wait checks stay) | 150 |
| Smaller: ends, inbox, status texts, story check, store, command lists | 540 |
| **Out, about** | **2,900** |

| In | Lines |
|---|---|
| The list and the line | 130 |
| Ideas: same file, double, end | 100 |
| Git-only evidence, one `end` | 50 |
| The update, two steps | 200 |
| Clean-start table, yes, undo | 150 |
| The batch's closing jobs in the daily run; old commands answer | 70 |
| **In, about** | **700** |

| Also touched | How |
|---|---|
| Callers outside: `scripts/dashboard`, `scripts/ship`, `scripts/hooks`, `scripts/checks`, `scripts/codex`, `scripts/lanes`; pages in `dashboard-src` | about 20 files, small changes, about even |
| Texts: skills `orchestrate`, `triage` (goes), `regroup`, `checkup`, `session-end`, `feature-build`; rules `story-writing`, `review-buckets`; both playbooks | shorter |
| Tests: about 55 files, 7,700 lines are about what changes | roughly 5,000 out, 1,300 in |

Old conversion steps (`migrate-*`, about 600 lines) stay: a project may update from any older format.

## Build order: two stories, two PRs

One PR would be about 10,000 changed lines in more than 100 files, clash with nearly every running story, and mix two results. Two is the smallest number where each has one result and main works after each.

| Story | Result | Goes | Main after it |
|---|---|---|---|
| 1. One list with a line | "What comes next" has one answer | batch, goal steps, rank, `plan.json`, "General" | all entries of today still work, in one order; mains and parts still shown |
| 2. Three things and a clean start | idea, story, track; the list is short | mains, parts, punch lists, gaps runs, triage, sweep, typed "done" | the whole model; the board (#965) can start |

Order inside each: conversion and readers first, then commands, then removal, then texts. Each story removes more than it adds.

- Before 1: the running builds merge, or keep their branches untouched (the update keeps number, branch and PR).
- Before 2: question 5. What stays of #1151 (hook questions close, finds answered before the merge) lands first.
- Each story brings its own format step, so a project may stop after 1.

## Risks

| Risk | Guard |
|---|---|
| The conversion loses or doubles an entry | count before and after must match, per kind; else the update puts the copy back |
| Running agents write with old commands | old names answer with the new one for one release; job cards of running work stay valid |
| One story grows without end, because parts are only lines | the size warning stays; over the limit the spec is cut into stories in a row |
| Ideas become the new pile | they end; same file and text is one line; session start names only the count |
| Fixing finds in the story slows every merge | question 2; compared for two weeks with today's review rounds |
| The user must order more by hand | only the few above the line matter; the main conversation proposes |
| #965 is redrawn twice | its record is fed as in `story-model-today.md`; only parts and punch lists leave its pictures |
| Long work in the busiest folder | story 1 first and alone; no other story on `scripts/story` meanwhile |

## Test plan

Journeys `model-update` and `clean-start` in `story-model.md`. Fixture: a small list made up for the test, with every old kind once, never this repo's own state.

## Status

- 23-12: first draft. Counts from the real list, read only. The sort is a proposal, not checked against the code.
