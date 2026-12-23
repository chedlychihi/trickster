<!-- template: spec -->
# Story model: the trial, the way back, the clean start, the size

Part of `story-model.md`.

## Spec values

Every section below, up to the Test plan.

## Any project

| Project | What holds |
|---|---|
| Without GitHub | Status reads git only (`story-model-rules.md`, "Done"). Checks and review come from trickster's own records |
| GitHub not reachable | The last known status with its age; nothing moves back |
| Two clones | Each keeps its own list and its own line, as today; the other clone's merged stories show read only. One shared line would need a shared store: not included |
| New project | One list, no track, no line. Without a line the whole list counts as the plan |
| Own stages, own kinds | Stay as config extensions |

Not proven: a merge without GitHub was only read, not run. `trickster merge` reads the PR through GitHub, so such a project merges in git by hand.

## The update

- It converts, it never judges: no entry is dropped by it. The rows: `story-list-line-data.md` and `story-three-things-data.md`, "Conversion".
- It prints each count before and after; one that differs puts the copy back.
- Running work keeps number, branch, PR, card and agents.

## Trial

The first story's conversion, run on 23-12 on a copy of the real list. The copy was held in memory, not in a folder: a hook keeps agents from writing any state folder. The real files had the same checksum before and after.

| Checked | Result |
|---|---|
| Entries before / after | 968 / 968; 924 with a place, 44 ideas without; no number twice |
| Anything else on an entry changed | 0 |
| Open stories of the batch, their order | the same 11; two more are ideas and stay ideas |
| Above the line | 21 open: those 11, 8 open parts of theirs, and 2 parts of a listed idea |
| Count | 39 of 50, the same as today's status (parts not counted) |
| To do, whole order | the same 29 as today's plan |
| Running work below the line | none |
| Entries in a track | none lost; 4 numbers in the track lists have no entry any more; the trial gave parts their main's track, so two tracks counted one more; the spec no longer does that |

- Different on purpose: today running stories are listed first and held ones last; now each keeps its place.
- Seven done stories have no `doneAt`; without the merged fact as a second source the count was wrong (31 of 43 on the first run).
- Run twice: the second time with the critic's rule for a listed idea's parts.
- Not tried: writing the file, the backup, the way back, the second story's conversion.

## The way back

Two halves, and both are needed. The last backup of the older format is never pruned:

1. The config PR of the update is reverted, for every clone. An older version refuses a newer config.
2. Each clone updates to the older version, which puts back the copy of its state folder made before.

Stories written after the update are not in that copy. From the next format on, going back saves the newer state first (#1191) and names its folder. The first step back, from format 22 to the version before it, runs the older code and saves nothing: copy `.trickster/stories.json` aside by hand before it (tried 23-12: a story filed after the update was gone).

## The clean start

Once per project, after the update, with normal commands (part of `story-three-things.md`):

1. An agent reads the open entries against the code and writes one table: entry, proposal (keep, idea, put into, drop), reason, and for "already built" a file and line on the main branch.
2. The user says yes to all, to all but some, or no. Before that nothing changes.
3. The main conversation runs the ends. A wrong one is taken back with `reopen`.

**The 392 old small finds**, in the same go: an agent reads each once. Risks and what someone meets in natural use become ideas, the rest is closed as "old list, not carried over" and stays searchable. Both counts are in the table before the yes.

### Trial sort of the 90 open entries

By title, details, steps and holds; **not** checked against the code. #1151 did check code on 22-12: of 98 open stories 17 were finished or double and 32 partly done, so more may end than shown here.

| Proposal | Count | Which |
|---|---|---|
| Keep: has a branch, spec or build now | 11 | 829, 965, 982, 1010, 1086, 1101, 1151, 1174, 1178, 1189, 1191 |
| Keep as a story | 11 | 25, 64, 233, 451, 630, 743, 967, 1147, 1162, 1163, 1186 |
| Idea | 33 | 261, 327, 426, 632, 695, 709, 716, 766, 779, 796, 814, 816, 848, 851, 852, 879, 882, 927, 930, 933, 963, 975, 976, 999, 1038, 1043, 1106, 1109, 1124, 1130, 1182, 1188, 1190 |
| Put into another | 18 | 256, 403, 693, 832, 856, 970, 1018, 1026, 1078, 1128, 1131, 1132, 1133, 1137, 1138, 1157, 1167, 1187 |
| End: a theme, its open parts live on | 5 | 20, 34, 84, 689, 1121 |
| End: small-find lists, once read | 10 | 810, 1029, 1068, 1076, 1077, 1079, 1112, 1114, 1120, 1176 |
| Drop | 2 | 349, 1119 |

After it: **22 stories and 33 ideas** instead of 90 entries. Guard fixes (#1184) and Design polish (#1181) are merged and no longer in the list.

| Example | Proposal | Reason |
|---|---|---|
| A screen story keeps its own pictures (#1086) | keep, above the line | in its checks |
| Board: one column per stage (#965) | keep, right below this model; hold ends on #1191 | shows this model; one PR, eight lines |
| Checks page look (#1018) | into Story window and Checks page (#1186) | #1186's text already takes it in |
| Start hook caps agents at the mode's slots (#403) | into Agent models and effort (#1101) | its part B is "how many at once" |
| Tracks can be reordered (#1131) | into Workflow gaps run 23-12 (#1189) | built there; one order replaces it later |
| Test suite clean-up (#64) | keep; parts D (#1137) and E (#1138) become its lines | PR 567 held only specs, so it is not done |
| Orchestrator guardrails (#84) | end: theme | its 11 open steps are read first; real ones become ideas |
| Small fixes in one gaps PR per run (#1157) | into Scripts do the mechanical steps (#967) | gaps are fixed on the spot or named when the line is reached (`story-model-rules.md`, "A workflow gap"); "one command runs review to merge" is still wanted |
| Cards naming only a root file are refused (#779) | idea | one small fault, nobody plans it |
| Session problems 20-12 (#1119) | drop | empty entry |

## Size (by reading; not measured by a build)

`scripts/story` today: 140 files, about 13,800 lines.

| Out of `scripts/story` | Lines |
|---|---|
| Batch, goal steps, next list, most of the computed plan (`followOf` stays: `dashboard/status-band.js` needs it) | 420 |
| Triage and sweep (`triage-pass`, `triage-state`, `triage-proofs`, `sweep`, `sweep-apply`) | 720 |
| Small-find lists (`list-notes`, `related`, part of `verdict-lows`); mostly gone with #1151's part | 300 |
| Two-file track placement (`placement`, `drift`, `criteria`, half of `tracks`) | 330 |
| Main stories and parts (`upkeep`, `parent-repair`, parts of `mains`, `spec-parts`, `links`; the in-flight limit in `mains.js` stays) | 230 |
| Ranking (`planner`; clash and wait checks stay) | 130 |
| Smaller: ends, inbox, status texts, story check, store, command lists | 370 |
| **Out, about** | **2,500** |

| In | Lines |
|---|---|
| The list, the line, its count | 150 |
| Track: still to do; checklist line with its agent | 60 |
| The merge waits for open lines | 40 |
| Put X into Y, with the check at the yes | 50 |
| Done by files changed, reverted, closed, git only; one `end` | 110 |
| Ideas on the same file; holds that must name an end | 50 |
| The update, two steps | 200 |
| Batch's closing jobs in the daily run; old commands answer | 70 |
| **In, about** | **730** |

| Also touched | How |
|---|---|
| Callers outside: `scripts/dashboard`, `scripts/ship` (also `story.js`: the rank), `scripts/hooks`, `scripts/checks`, `scripts/codex`, `scripts/lanes`, `bin/trickster.js:141` (`parent-repair` in the doctor); pages in `dashboard-src` | about 20 files, small, about even |
| Texts: skills `orchestrate`, `triage` (goes), `regroup`, `checkup`, `session-end`, `feature-build`; rules `story-writing`, `review-buckets`; reviewer agents; both playbooks | shorter |
| Tests: about 55 files, 7,700 lines are about what changes | roughly 4,500 out, 1,300 in |

Old conversion steps (`migrate-*`, about 600 lines) stay: a project may update from any older format.

## Slow and flaky tests

Today `lanes/history.js` writes them as finds on a list of their own. They stay in the test history file, which already holds each run and what was reported; the measured cause is stored there too.

- `trickster story status` says how many are open. `tests.onFinding: "story"` becomes `"report"`, which exists.
- The daily run measures the causes that "Batch done" measures today.
- One that must be fixed is a story, made by a person.

## Build order

| # | Story, one PR each | Result | Main after it |
|---|---|---|---|
| 0 | The sweep story (#1151), cut to hook questions and small finds; exists, tests written | hook questions close; each find is answered before the merge; only risks and natural use are reported; slow tests keep their own home | old lists are closed to new finds; all else as today |
| 1 | One list with a line (#1191) | one answer to "what is next": batch, goal steps, rank and `plan.json` go | all entries still work, in one order; mains and parts still shown |
| 2 | Three things (#1192) | idea, story, track: mains, parts, triage, sweep and typed "done" and "General" go; put into, still to do, the merge waits; then the clean start | the whole model; the board (#965) can start |

- **Why 0 is first:** each review verdict with small finds reads the track file and "General" (`verdict-lows.js:32-47`). Removing those first would break it, or rewrite code that is then thrown away.
- **Why two for the model, not one:** one PR would be about 9,000 changed lines in more than 100 files and mix two results. Two is the smallest number where each has one result and main works after it.
- Order inside each: conversion and readers, then commands, then removal, then texts. Stories 1 and 2 each remove more than they add.
- Each brings its own format step, so a project may stop after 1.

## Other stories

From their branches and specs on 23-12. "Side by side" means: no more than a few lines in the same file.

| Story | One list with a line | Three things | Shared files |
|---|---|---|---|
| Workflow gaps run 23-12 (#1189) | before | before | `tracks`, `store`, `stories`, `cli-status`, `related`, `triage-state`; its format-check fix is needed |
| Sweep story (#1151), as cut | before | before | `verdict-lows`, `list-notes`, `store`, `orchestrate`, `triage-*`; it ends new finds on lists |
| Agent models per work profile (#1101) | before | before | `planner`, `orchestrate`, `cli-cards`, `config-work` |
| Skill recap (#1010) | before | before | `cli`, `orchestrate`, `orchestrate/batch.md` |
| Speedometer (#1178) | after | side by side | `cli-status`, `status-print`, `next`, `orchestrate/batch.md` |
| Lessons (#982) | side by side, not with part F | side by side, not with part I | `orchestrate`, `config-work`, `orchestrate/batch.md` |
| Files agents and users read (#1174) | before part F, else after | before part I | all skills, rules, agents, both playbooks |
| Test suite clean-up, its parts that move test files (#1137, #1138) | after | after | the test files both specs rewrite |
| The new board (#965) | after | after | `status-band`, `new/state`, `data` |

A screen story keeps its own pictures (#1086) merged on 23-12. The first story's branch starts from a main that has it.

## Risks

| Risk | Guard |
|---|---|
| The conversion loses or doubles an entry | the count per kind must match before and after; else the update puts the copy back |
| A PR that raises the config format cannot pass today: the installed check before each commit refuses a config newer than itself | #1189 fixes it first |
| Running agents write with old commands | old names answer with the new one for one release; job cards of running work stay valid |
| One story grows without end | the size warning stays; over the limit the rest goes to the track's "still to do" |
| Reviewers drop a real fault as "not natural use" | a risk is always reported; for two weeks faults found later are compared with reviews that saw them |
| Ideas become the new pile | their number stands beside the line, every day |
| The user must order more by hand | only what stands above the line matters; the main conversation proposes |
| Long work in the busiest folder | one of the three at a time; no other story on `scripts/story` meanwhile |

## Test plan

The update journeys of the two specs. Fixture: a small list made up for the test, with every old kind once, never this repo's own state.

## Status

- 23-12: third draft. Counts from the real list, read only. The sort is a proposal, not checked against the code.
