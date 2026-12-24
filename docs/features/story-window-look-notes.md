# Story window look (#1020): problem, threats, alternatives, critique

## Problem
Before pictures: `docs/pictures/1020/before-1020-1440.png@ff96230` (To do), `before-1015-1440.png@a77aa62` (Done), `before-1072-1440.png@a91bc2f` (7 life
points), this repo's dashboard, 19-12, 1440 x 900.
- One long scroll: details, Life, the read-only line, Now, prompt, Done when, Steps, Notes, Agent runs and History stack in one column;
  on a story with a long details text the Now box and the answer sit below the fold.
- The Now box (stage, Next, You) is three rows for one sentence, and no picture shows the step order spec to merge the Plan target uses.
- Section headers are plain 13 px lines (`h3` plus a muted count); the target's shape (icon, bold title, count pill, ghost action) is
  nowhere.
- A story with 7 life points overflows sideways in the 560 px window: `.story-life` is one `flex` row (`story.css:65`), so the window
  body shows a horizontal scroll bar (`before-1072`).
- What the story has (its spec, branch, PR, job card, facts) is not shown; the owner runs `trickster story show` for it.
- The read-only line ("This browser can only look…") sits between Life and Now, far from the controls it explains.

## Threat model
The window shows a spec's text. Defends against a story record or fact naming a file outside `docs/specs/` (a hand-edited
`stories.json`, a sloppy agent's fact), and against markup in a spec reaching the page as HTML. No new reader and no new route: the
server puts only the basename of the fact's spec (`SPEC_FILE` matched, `scripts/story/spec-ready.js:17`) in `docs.spec`, and the page
reads the text through the existing `/api/reports/spec/<name>?text`, whose `readReport(root, config, "spec", name)`
(`scripts/dashboard/reports.js:53`) refuses `\`, `/`, `:`, `..` and absolute names, lists the file in the folder first, opens it with no
link followed, rechecks dev and inode and the real path inside the folder, and cuts at 200 KB with `truncated`. The root is the server's
(`mainCheckout`, `server.js:126`), the same checkout `/api/reports/spec` reads. The page shows the text as a text node.
`SPEC_FILE` alone accepts a spec name that climbs out with backslashes and a spec name with a colon stream (an NTFS stream); `readReport` refuses both.
Bug classes tested: `../` and `..\` in the fact, an absolute path, an NTFS stream name, a link named like a spec, a folder, a file over
200 KB (truncated), `<script>` in the text, a PR value that is not a number. Security review: Part D is risky-route (the
security-reviewer reads it beside the card-reviewer).

## Alternatives and non-goals
Replace Life with the pipeline: the owner keeps both (19-12). Tabs for every section (Steps, Notes…): the Story tab would lose what the
owner acts on. Facts decide `now`: a project that skips a fact would show the wrong step; the stage decides. The spec's markdown as HTML:
a renderer and an injection surface, not asked. A remembered tab per story: not asked. The "Done", "Building" and "Waiting" badges on Done
when and Steps rows, and chips (a version, a story id) on Steps, as the target draws them: no data says which line is being built, so a
row is done or not done only. Kept as today, though the target does not draw them: the "Last check" fold (tab Story), the tag, agent and
risky head chips, the queued-answer status with Undo (in the Needs you card), the pinned Add and Move to footer. Non-goals: new stages, a width setting (720 px fixed, narrower screens as today), what any control writes, the Board's
own Now strip.
