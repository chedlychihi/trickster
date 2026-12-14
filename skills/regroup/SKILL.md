---
name: regroup
description: "Use when three or more open stories touch the same screen, page or module, when a redesign or rewrite of an area is planned, or when the owner asks to regroup stories."
---

# Regroup (docs/specs/draft-way.md, values 8 to 10)

Overlapping stories become one main story with parts that ship on their own. Only the owner confirms a regrouping; a subagent never regroups.

## When

Offer it once per area, when:
- three or more open stories touch the same screen, page or module;
- a redesign or rewrite of that area is planned;
- the owner asks.

A "not now" is a note on the main story (`story log <id> --kind note`); no new offer until a story joins the area.

## Read

Read every open story of the area in full, with its log (`trickster story show <id>`). Nothing is moved while reading.

## The proposal

One table, then one question: "yes, or what should change". Columns:
- the new main story and its parts: each part has what the owner gets when it ships and the old stories it takes in (id and title);
- below it, the stories already solved (with the proof), the ones to drop, the ones that go elsewhere.

Rules: each part ships on its own and is complete when it ships; at most 7 parts; an existing story that fits a part is kept and renamed, never copied; a story in progress is never closed, it becomes the part it fits. Nothing is moved before the yes. Unattended, the table waits as a proposal in the return report.

## After the yes, in this order

1. Make the main story (`trickster story add "<title>"`, or `story idea "<title>"` while a batch is open) and its parts: `trickster story triage <id> accept --main <main>`; an old story that fits is renamed (`story set <id> --title "<title>"`).
2. The owner's words go whole into a `decision` on the new part (`story log <part> --kind decision --source "<owner's message>" "<words>"`); a note is moved the same way (`--kind note`).
3. Open steps: `trickster story resolve <id>.<n> moved --to <part>`. A part with ten open steps gets the rest as one note.
4. Close the old stories, each with its reason:
   - moved: `story resolve <id> moved --to <part>`;
   - done: `story resolve <id> done --pr <n>` (or `--no-pr --reason "<why>"`);
   - dropped: `story resolve <id> wont-do --reason "<owner's words>"`, 200 characters at most.
5. A last look compares the area's open stories with the table and reports in two lines: what is in each part, what is left.
