<!-- template: spec v4 -->
# Dashboard sections each own a folder: code, styles and data apart (#1150)

Goal: a change to one dashboard section touches one folder, so two section stories share no section source. A move and a split only: no pixel, word or behaviour changes.

Targets: `docs/specs/pictures/dashboard-section-folders-1.png@d8c1cfa`, `docs/specs/pictures/dashboard-section-folders-2.png@78ebab3`, `docs/specs/pictures/dashboard-section-folders-3.png@b6cf3a9` (owner confirmed); 22-12, "Yes, exactly as today": today's Board with the Plan open, story window and Checks page. Taken from main: 1440x4000, clock fixed at 22-12 10:00Z, sample data; retake: a throwaway server on port 7811 (not committed)

Owner's words (21-12): "maintain each section separately; pages and Board parts get their own folder with their own CSS; style.css split per page; move only, no behaviour change; before other dashboard builds to avoid conflicts".

Who: whoever changes this repository's dashboard. Settings, notifications: none.

## Problem
| Today | Effect |
|---|---|
| `dashboard-src/board/` holds 24 files of seven sections side by side | a section's files are found by reading imports |
| `board/board.css` styles Needs, the strips, the Checks strip and Agents; `board/cards.css` styles search, columns, cards and Done | two section stories edit the same sheet |
| `style.css` holds the reset, the frame, every shared part and the loading blocks | every story that needs a shared rule edits it |

## Finished tree
```
dashboard-src/
  main.jsx  router.jsx  package.json  package-lock.json  vite.config.js      (stay; style.css is gone)
  board/    Board.jsx  data.js  route.js  seen.js  board.css (strips, bars)
    needs/    Needs.jsx  NeedRow.jsx  needs.css
    plan/     PlanStrip.jsx  PlanNow.jsx  PlanSteps.jsx  PlanTracks.jsx  Docs.jsx  plan.js  plan.css
    checks/   ChecksStrip.jsx  checks-strip.css
    agents/   Strips.jsx  agents.css
    tools/    Tools.jsx  tools.css
    columns/  Columns.jsx  Card.jsx  groups.js  columns.css
    done/     Done.jsx  done.css
  checks/   as today; checks.css gains .head-search
  inbox/    Idea.jsx  idea.css
  story/    as today without Copy.jsx; story.css without .story-copy
  shared/   as today (Skeleton.jsx too), plus words.js  queue.js (from board/)  Copy.jsx (from story/)
            base.css  parts.css  skeleton.css (from style.css)  frame.css  story-parts.css
```

## Use cases
- A builder changes one Board section: its code and its sheet are in one folder → Spec value 1
- Two builders change two sections at once: they share no section source; only the two built files clash, and those are rebuilt → Spec value 1
- A builder adds a section: a folder, and one line in the list of sheets → Spec value 3
- The owner opens the dashboard after the update: nothing looks or acts differently → Spec value 4
- A section imports another section's file: the test names it → Spec value 5

## User journeys
First and daily:
- 1. Open the Board, the Plan, a story and Checks after the move 2. each looks and works as before. → test: section-folders-same-screens
- 1. Add a file to a section 2. it imports only its own folder, the Board's own files or `shared/`. → test: section-folders-layout
Failure and recovery:
- 1. A sheet is left out of `main.jsx`, or imported twice 2. the layout test names it. → test: section-folders-layout
- 1. `app.js` or `app.css` is not rebuilt 2. the existing build test is red where the tools are installed. → test: section-folders-same-build
Another person or machine:
- 1. An install without `dashboard-src/` 2. it gets the same two built files, by the same names. → test: section-folders-same-build
Leaving and off: none: a move of source files has nothing to turn off

## Spec values
1. Every page (`checks`, `story`) and every Board section (`needs`, `plan`, `checks`, `agents`, `tools`, `columns`, `done`) has its own folder with its own code and its own sheet; `inbox` too. File names stay; only folders change.
2. A file or class used by two or more sections stands in `shared/`; what only the Board page uses (`strips`, `bar`, `route.js`, `seen.js`, `data.js`) stays directly in `board/`. One exception: `shared/Skeleton.jsx` and `shared/skeleton.css` draw the Board's loading blocks, but `shared/Frame.jsx` uses them as every page's default.
3. `main.jsx` imports every sheet, once, in this order: `shared/base`, `shared/frame`, `shared/parts`, `shared/skeleton`, `board/needs/needs`, `board/board`, `board/checks/checks-strip`, `board/agents/agents`, `board/tools/tools`, `board/columns/columns`, `board/done/done`, `shared/story-parts`, `story/story`, `inbox/idea`, `checks/checks`, `board/plan/plan`. No other file imports a sheet. The test holds only: each sheet once, `shared/base`, `frame`, `parts` first, `board/needs/needs` before `shared/story-parts`; so a new section adds one line and edits no test.
4. No pixel, word, address, hook (`data-*`), class name or control changes.
5. A section imports from its own folder, a file directly in `board/`, and `shared/`. Three files put sections together and may import any: `main.jsx`, `router.jsx`, `board/Board.jsx`. Five links between sections exist today and stay, listed in the test: `board/plan/PlanTiles.jsx` → `board/needs/say.js` (#965), `shared/Frame.jsx` → `inbox/Idea.jsx`; `shared/menu.js` → `checks/data.js`; `board/checks/ChecksStrip.jsx` → `checks/data.js`; `story/Story.jsx` → `board/needs/NeedRow.jsx`.

## Compare list
- Every screen of the picture table: target as today → no difference

## How "no pixel changes" is proven
| Proof | What must hold | Tried 21-12 in a throwaway copy |
|---|---|---|
| `app.js`, before and after | byte for byte equal | equal |
| `app.css`, before and after | the same rules in any order (built with `--minify false`, sorted) | equal: 678 rules, both files 54,575 bytes |
| Order of the rules | no element of any state below matches both rules of a pair that changed order (equal specificity, one shared property) | 208 pairs, none found by reading the names; the check in the page is open |
| Pictures | `trickster shot --diff <after> <before>` prints "no difference" for each pair | open |

- The order check is a throwaway script on `scripts/lib/browser.js`'s DevTools connection. In each state it runs `querySelectorAll` for both selectors of every pair, `:hover` and the like taken off, and prints each shared element and each pair it never met. It sees the whole page, Done too. A shared element: that rule moves to a sheet that keeps today's order. A pair never met is judged by hand. The output goes in the PR.
- Every picture takes `--height 4000`: the page scrolls inside a frame as tall as the window, so the default 1000 cuts Done off. The first Board picture is checked by eye to show Done.
- Known trap: `.window p` must stay after `.need-in p` (both hit a Needs row inside the story window): it goes to `shared/story-parts.css`.
- Pictures, 1440 wide, before and after from one throwaway project with sample data, each on its own free port, never the owner's dashboard:

| Page | States |
|---|---|
| Board | all strips folded with an open Needs row; loading blocks and lost connection (a throwaway server in front that holds, then drops, `/api/state`) |
| Plan | open with a track open and All reports; a document window |
| Checks strip, Agents strip | each open |
| Search and filter | results open; menu open |
| Columns, Hold, Done | grouped columns; Hold open; Done |
| New idea | its window |
| Story window | each tab; a waiting answer; a copy block |
| Checks page | a failed run; the log window |

- First a control pair, two pictures of the "before" build: "no difference". A clock or age word that differs is shot again within the same minute, never waved through.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The files move, code unchanged | 2 |
| B | The sheets are split per section | 3 |
| C | Proof and notes | 2 |

One branch, one PR, commits in this order:
- A1 the layout test (first commit, failing). A2 `git mv` of the files in the tree above; only import paths change.
- B1 `style.css` into `shared/base.css`, `frame.css`, `parts.css`, `skeleton.css`. B2 `board.css` and `cards.css` into the section sheets, shared classes (`.btns`, `.err`, `.cmd`, `.more`, `.when`, `.empty`, `.pill`, the `.chip` extras, `.sres .n,.hold-list .n`, the `[data-edge]` colours) into `parts.css`. B3 `.idea-*`, `.head-search`, `.story-copy`, `.window p` to their homes; the one list in `main.jsx`; `npm run build`, both assets committed.
- C1 the four proofs, results in the PR text. C2 `docs/rules/dashboard-look.md` paths and one line on where a new file goes; `docs/changes/1150-section-folders.md`.

## Reuse
- `trickster shot` and `shot --diff` (`scripts/lib/browser.js`, `picture-diff.js`); the build test in `test/unit/dashboard-build-rules.test.js`.
- New: one layout test. The order check and the holding server are not committed.

## Touches
| What | Files |
|---|---|
| Moved | `dashboard-src/board/` files named in the tree, `dashboard-src/board/words.js`, `dashboard-src/board/queue.js`, `dashboard-src/story/Copy.jsx` |
| Split or removed | `dashboard-src/style.css`, `dashboard-src/board/cards.css` (both gone), `dashboard-src/board/board.css`, `dashboard-src/shared/frame.css`, `dashboard-src/story/story.css` |
| Import paths or rules added | `dashboard-src/main.jsx`, `dashboard-src/router.jsx`, `dashboard-src/board/Board.jsx`, `dashboard-src/board/data.js`, `dashboard-src/checks/*.jsx`, `dashboard-src/checks/data.js`, `dashboard-src/checks/checks.css`, `dashboard-src/story/*.jsx`, `dashboard-src/shared/story-parts.css` |
| Built, the only product files | `scripts/dashboard/assets/app.css`; `scripts/dashboard/assets/app.js` stays byte equal |
| Notes | `docs/rules/dashboard-look.md`, `docs/changes/1150-section-folders.md` (new) |
| New test | `test/dashboard/section-folders.test.js` (already in the dashboard lane) |
| Old tests that name these paths, unchanged | `test/helpers/new-sources.js`, `test/unit/dashboard-build-rules.test.js`, `test/unit/dashboard-new-rules.test.js`, `test/unit/dashboard-new-board.test.js`, `test/unit/story-pipeline-rules.test.js`, `test/journeys/new-finish-edges.test.js`, `test/journeys/board-todo-orderof.test.js` and `test/unit/dashboard-new-look.test.js` (both read rules of the built `app.css`) |
| Lanes | dashboard, and those the assets select |

In flight:

| PR or story | Shared file | Order |
|---|---|---|
| PR 591 (dashboard port, #1065) | none | 591 first |
| PR 575 (test move, #1135, draft) | `dashboard-src/board/Board.jsx`, one comment line; it moves tests | either; the later one merges main |
| Plan panel parts B to D (#1096) | `board/Board.jsx`, `board/data.js`, every Plan file, both assets, `dashboard-look.md` | this first |
| Board stages (#965), Checks look (#1018), Board strips (#1019), Board top (#1016) | the files of their section | this first |

## Alternatives and non-goals
- Not chosen: each section file imports its own sheet. A new import could then change a colour.
- Not chosen: byte-equal `app.css`: today's 37 runs of rules need far more sheets.
- Not included: CSS modules, new shared parts, removing unused rules (`.cmd` moves as it is), server files in `scripts/dashboard/`, renaming `Strips.jsx`.

## Threat model
None: `app.js` stays byte equal, so nothing that runs in the page changes.

## Design probe
Uncovered: a class added to the wrong sheet: a review point, no test → Not included
General form: a page or a Board section is one folder with its code and its sheet.
Wins: Plan, Checks and Board stories stop sharing sheets.
Cost: one build, about 15 picture pairs, two throwaway scripts.
Changeability: a new section is one folder and one line in `main.jsx`.

## Rollout
One PR after PR 591 and before any other dashboard build. The two built files are never merged by hand: merge main, `npm run build`, commit. No migration. Undo: revert the PR. An open branch merges main; its edits to `style.css`, `board.css` or `cards.css` are placed by hand.

## Contract
Kept: the two asset names and addresses, `npm run build`, every `data-*` hook, class name and control row. Changed: source paths under `dashboard-src/`.

## Test plan
Journey section-folders-layout (test/dashboard/section-folders.test.js), fails today:
  1. each folder of Spec value 1 exists and holds a sheet; no sheet stands directly in `dashboard-src/`
  2. every sheet is imported once, only by `main.jsx`, with the three order rules of Spec value 3
  3. every import between sections is one of the five links of Spec value 5; a made-up fifth is named
Journey section-folders-same-build (test/unit/dashboard-build-rules.test.js), exists, passes before and after:
  1. the committed assets equal what the sources build; an install has them without `dashboard-src/`
  2. by hand, once: the first three proofs
Journey section-folders-same-screens (the dashboard lane and the picture pairs):
  1. the existing Board, Plan, Checks and story window journeys pass unchanged
  2. every pair of the picture table says "no difference"

## Open questions
Answered 22-12: the target is "exactly as today". Both below are the owner's words in the story, done only in part.
1. "Data apart": how far?
   - (Recommended) `board/data.js` stays one file, apart from code and styles: the Board reads most of it and `app.js` stays byte equal, the strongest proof.
   - Its functions move to the `needs`, `columns` and `tools` folders: `app.js` is no longer byte equal (tried); what two sections use stays in `board/data.js`.
2. "style.css split per page": it holds no page's own rule but the Board's loading blocks; every other class is drawn by `shared/` code.
   - (Recommended) split by kind into four `shared/` sheets; each page's own rules are in its own sheet already.
   - Also move the loading blocks to `board/`: `Board.jsx` must hand them to the frame, a code change, so `app.js` is not byte equal.

## Critique
Critic: spec-reviewer 1150-spec-reviewer at 65a94e2, 8 findings
- 1 taken: the owner's 22-12 answer is the target; the three pictures are still to be taken → Targets.
- 2 taken: the built files clash in any two builds and are rebuilt, never merged by hand → Goal, Use cases, Rollout.
- 3 taken: a named order check in the page, over every pair and state → the proof table.
- 4 taken: `--height 4000`, Done checked by eye, a throwaway server for the loading and lost states → pictures.
- 5 taken: `.hold-list .n` and `[data-edge]` are used by two sections and go to `parts.css`; the skeleton is a named exception → value 2, B2.
- 6 taken: the test holds three order rules, not 16 places; the three assembling files are named → values 3 and 5.
- 7 taken: both points are asked, and the wrong drawback (Done importing from Columns) is gone: `aboutOf` stays in `board/data.js` → Open questions.
- 8 taken: both tests added as unchanged → Touches.
Draft read: ux-reviewer 22-12 at b60f2f46: sound target; only the footer version may differ; inbox and other unshown states are pairs.
Owner: agreed 22-12, values c43603cf, main 5c943acd5

## Status
Drafted 21-12 on main 5c943acd; the move was tried in a throwaway copy. 22-12: critic's 8 findings taken, target confirmed. Questions 1 and 2 answered with the recommended answers; built (A, B, C), journey section-folders-layout green.
