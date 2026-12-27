# Dashboard: the Board's lists and cards, pictures, movement

Part of `dashboard-look.md`; paths are under `dashboard-src/`.

| Element | Looks like | Use for | Code |
| --- | --- | --- | --- |
| Section list | name in capitals, count, a line; rows of 51 px; empty: one word on the head line | Needs you, Drift, Done, Detours, Now, Next, Tracks, both halves of Agents and reports; only what is inside a row differs | `shared/List.jsx` |
| List foot | "n more" makes the list taller once, "Show less" makes it small again; beside it "19 more, scroll"; only the wheel scrolls, after a click into the list | every cut list | `shared/Foot.jsx` |
| Opener | sign `right`, 14 px, turns 90 degrees; the height glides both ways, in every browser | everything that folds | `shared/Opener.jsx` |
| Row grid | sign, who or what, story, time in fixed columns | Agents and reports | `shared/GridRow.jsx` |
| Eye | icon only, on hover and focus, before the copy sign | opens the quick view beside the title | `shared/RightClick.jsx` |
| Track row | chevron, name, segments, "n open"; the open line stays on top; stories in one column; cut between two tracks, order held under pointer or focus | progress of a group | `board/plan/PlanTracks.jsx` |
| Done rows | result, how it went, day | Done | `board/done/` |
| Stage line | eight stages with counts; the part in view can be dragged | over the columns | `board/columns/StageLine.jsx` |
| Card, column head, slim stage, idea line | 3 px left edge in the tone, 8 px corners; steps at most 10 pieces; an idea is a line, no card | the columns | `board/columns/` |
| Picture strip | one picture in view, name and "2 of 13" below; arrows on hover, dimmed at an end | several pictures of one story | `shared/PictureStrip.jsx` |
| Picture window | one size, the picture whole and never larger than it is | a picture, big; the only window in the middle that shows no text | `shared/PictureWindow.jsx` |

## Movement

The only movements (`shared/motion.js`, `motion.css`; rules in `docs/specs/board-follow-ups-motion.md`). "Animations" at the foot of the left menu switches them; the system's own setting is the start.

| Name | When | What moves | Time |
|---|---|---|---|
| Open | a row, track, section or card part opens or closes | the height; the rows below move along; the arrow turns | `t-open` (160 ms) |
| Place | a story reaches another stage, a row or track changes its place | the card or row glides from the old place to the new one | 200 ms |
| Mark | with Place, and on a new row | a soft light behind it: on while it glides, then it fades | 900 ms, colour only |
| Done | a stage, check or story finishes while the page is open | its check mark grows from 40 % to full size, once | 160 ms |
| Value | a bar or a count changes, never a time | the bar grows to its new length; the number fades to the new one | 200 ms |
| Panel | a click on a story, anywhere | the story's panel slides in from the right edge; out the same way | 200 ms; `t-open` to close |
| Slide | next or previous picture: on a card, in the quick look, in the story's panel, in the picture window | a carousel: the picture leaves to one side while the next comes in from the other; it follows a finger, let go past a third, or after a quick flick, it goes on, else back | 200 ms |
| Window | the quick look, the picture window or a menu opens | fades in and rises 6 px; closing fades | `t-open`; `t-fast` to close |
