---
name: regroup
description: "Use when three or more open stories touch the same screen, page or module, when a redesign or rewrite of an area is planned, or when the owner asks to regroup stories."
user-invocable: false
---

# Regroup

Overlapping stories become one set: a few stories that ship on their own, each with a checklist, in one track. Only the owner confirms a regrouping; a subagent never regroups.

## When

Offer it once per area, when:
- three or more open stories touch the same screen, page or module;
- a redesign or rewrite of that area is planned;
- the owner asks.

A "not now" is a note on one of the stories (`story log <id> --kind note`); no new offer until a story joins the area.

## Read

Read every open story of the area in full, with its log (`trickster story show <id>`). Nothing is moved while reading.

## The proposal

One table, then one question: "yes, or what should change". Columns:
- the track and its stories: each has what the owner gets when it ships and the old stories it takes in (id and title);
- below it, the stories already solved (with the proof), the ones to drop, the ones that go elsewhere.

Rules: each story ships on its own and is complete when it ships; at most 7 stories; an existing story that fits is kept and renamed, never copied; a story in progress is never closed, it becomes the story it fits. Nothing is moved before the yes. Unattended, the table waits as a proposal in the return report.

## After the yes, in this order

1. Make the missing stories (`trickster story add "<title>"`, or `story idea "<title>"` then `story accept <id>`) and set their track (`story set <id> --track <track>`); an old story that fits is renamed (`story set <id> --title "<title>"`).
2. The owner's words go whole into a `decision` on the story (`story log <id> --kind decision --source "<owner's message>" "<words>"`); a note is moved the same way (`--kind note`).
3. Open steps: `trickster story step move <id>.<n> --to <story>`. A story with ten open steps gets the rest as one note.
4. Close the old stories, each with its reason:
   - taken in: `story put <old> into <story>` (its text becomes a line of the checklist);
   - answered: `story end <id> answered --why "<proof>"`;
   - dropped: `story end <id> dropped --why "<owner's words>"`, 200 characters at most.
5. A last look compares the area's open stories with the table and reports in two lines: what is in each story, what is left.
