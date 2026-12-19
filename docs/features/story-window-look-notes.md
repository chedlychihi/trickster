# Story window look (#1020): problem, threats, alternatives, critique

## Problem
Before pictures: `docs/pictures/1020/before-1020-1440.png` (To do), `before-1015-1440.png` (Done), `before-1072-1440.png` (7 life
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

## Critique
- 1 taken: the stage decides `now` and facts only add times; the stage-to-step table and "not recorded" for fact-less earlier steps → value 1.
- 2 taken: sent back = the latest CHANGES run later than the latest non-carried, non-forced `approved` → value 1.
- 3 taken: the read-only line stays in `Story.jsx`, a pinned strip shown whenever off or `state.age` → value 9.
- 4 taken: Story tab by default; a save opens tab Story; empty tabs say one line; count 0 pills → value 5.
- 5 taken: `docs.pr = { number, url | null }` built by the server from the GitHub remote, tested without a remote and with a `javascript:` value → value 6.
- 6 taken: History facts by kind allowlist, newest 50, deduped against the log, tested with 200 facts → value 7.
- 7 taken: the old tests that must click a tab are named in Touches; the unit lane gets the new rules file.
- 8 taken: `Pipeline` and `Head` stay in `story/` until #1015 reuses them; the stale `titleOf` overlap line dropped → value 8.
Owner (19-12): Life kept below the pipeline → value 4; the Now card replaces the box → values 1-2; the answer pinned on every tab
→ value 3; Documents also shows the spec text, read-only → value 6, Threat model.
Security spec pass (19-12), all taken:
- 9 taken: no new reader or route: the window reads `/api/reports/spec/<name>?text` (`readReport`, `reports.js:53`) → Threat model, value 6.
- 10 taken: `SPEC_FILE` accepts `..\` and `a.md:b.md` (NTFS stream); `readReport` refuses both; both in the bug classes and tests.
- 11 taken: the shared 200 KB cut with `truncated`; the 300 KB test expects the cut → value 6, Test plan.
- 12 taken: the checkout read is the server's root (`mainCheckout`, `server.js:126`), as `/api/reports/spec` → Threat model.
- 13 taken: `docs.pr.url` only for a `/^\d+$/` number and a found GitHub repo; `1/../../x` gives no link → value 6, Test plan.
Target (owner confirmed 19-12, 7465bedd), taken: 720 px window → value 4; one Now card with pipeline, Who has it, Time, You and Next,
step times on hover → values 1-2; amber Needs you card capped at 25% → value 3; no count on tab Story, the green What changed card on a
Done story → value 5; Life with today's display → value 4; the header shape on every card → value 8. Declined from the drawing: the
Done, Building and Waiting badges on Done when and Steps rows and the chips on Steps (no data) → Alternatives and non-goals.
Draft read: ux-reviewer 19-12 at 6242e0ad, APPROVED with fixes, taken: a running agent or job wins the Build bar and Who has it, else
amber → values 1-2; sent back marks Review red though target 1 draws it grey → value 1; the keep-list (Last check fold, tag, agent and
risky chips, queued-answer status with Undo, pinned footer) → values 3-5, Alternatives and non-goals.
Owner: agreed 19-12, values 55a6bb1d, main 220c13354
