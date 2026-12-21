<!-- template: spec v4 -->
# Dashboard sections each own a folder: code, styles and data apart (#1150)

Goal: a change to one dashboard section touches one folder, so two sections can be worked on at once without a conflict. A move and a split only: no pixel, word or behaviour changes.

Targets: proposed, not confirmed: pictures of today's screens, taken from main before the build (Open question 2). The target of a move is "exactly as before".

Owner's words (21-12): "maintain each section separately; pages and Board parts get their own folder with their own CSS; style.css split per page; move only, no behaviour change; before other dashboard builds to avoid conflicts".

Who: whoever changes the dashboard of this repository. Settings: none. Notifications: none.

## Problem
| Today | Effect |
|---|---|
| `dashboard-src/board/` holds 24 files of seven sections side by side | a section's files are found by reading imports |
| `board/board.css` styles Needs, the strips, the Checks strip and Agents; `board/cards.css` styles search, columns, cards and Done | two section stories edit the same sheet |
| `style.css` holds the reset, the frame, every shared part and the loading blocks | every story that needs a shared rule edits it |
| `.head-search` (Checks) and `.idea-form` (new idea) stand in `shared/frame.css` | a page's own rules are in a shared sheet |
| six sheets are imported by `main.jsx`, `plan.css` by `PlanStrip.jsx` | the order of the sheets is in two places |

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
  shared/   as today, plus words.js  queue.js (from board/)  Copy.jsx (from story/)
            base.css  parts.css  skeleton.css (from style.css)  frame.css  story-parts.css
```

## Use cases
- A builder changes one Board section: its code and its sheet are in one folder → Spec value 1
- Two builders change two sections at once: they share no section file → Spec value 1
- A builder looks for a class drawn by several sections: it is in `shared/` → Spec value 2
- A builder adds a section: a folder, and one line in the list of sheets → Spec value 3
- The owner opens the dashboard after the update: nothing looks or acts differently → Spec value 4
- A section starts to import another section's file: the test names it → Spec value 5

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
2. A file or class used by two or more sections stands in `shared/`; what only the Board page uses (`strips`, `bar`, `route.js`, `seen.js`, `data.js`) stays directly in `board/`.
3. `main.jsx` imports every sheet, once, in this order: `shared/base`, `shared/frame`, `shared/parts`, `shared/skeleton`, `board/needs/needs`, `board/board`, `board/checks/checks-strip`, `board/agents/agents`, `board/tools/tools`, `board/columns/columns`, `board/done/done`, `shared/story-parts`, `story/story`, `inbox/idea`, `checks/checks`, `board/plan/plan`. No other file imports a sheet.
4. No pixel, word, address, hook (`data-*`), class name or control changes.
5. A section imports from its own folder, a file directly in `board/`, and `shared/`. Four links between sections exist today and stay, listed in the test: `shared/Frame.jsx` → `inbox/Idea.jsx`; `shared/menu.js` → `checks/data.js`; `board/checks/ChecksStrip.jsx` → `checks/data.js`; `story/Story.jsx` → `board/needs/NeedRow.jsx`.

## Compare list
- Every screen of the table below: today's picture, target the same picture → no difference

## How "no pixel changes" is proven
| Proof | What must hold | Tried 21-12 in a throwaway copy of this tree |
|---|---|---|
| `app.js`, before and after | byte for byte equal | equal |
| `app.css`, before and after | the same rules in any order (built with `--minify false`, sorted) | equal: 678 rules, both files 54,575 bytes |
| Order of the rules | every pair of rules that changed order, has equal specificity and shares a property is listed; on each pictured page no element matches both | 208 pairs; none found to share an element by reading the names; the page check is open |
| Pictures | `trickster shot --diff <after> <before>` prints "no difference" for each pair | open |

- `app.css` cannot be byte equal: `cards.css` has column headings after Done and `board.css` has shared classes between Needs rules, so gathering a section's rules moves them.
- Known trap: `.window p` must stay after `.need-in p` (equal specificity, both hit a Needs row inside the story window). It goes to `shared/story-parts.css`, which loads after `needs.css`.
- Pictures, 1440 wide, before and after from one throwaway project with sample data, each on its own free port, never the owner's dashboard:

| Page | States |
|---|---|
| Board | all strips folded with an open Needs row; loading blocks; lost connection |
| Plan | open with a track open and All reports; a document window |
| Checks strip, Agents strip | each open |
| Search and filter | results open; menu open |
| Columns, Hold, Done | grouped columns; Hold open; Done |
| New idea | its window |
| Story window | each tab; a waiting answer; a copy block |
| Checks page | a failed run; the log window |

- First a control pair, two pictures of the "before" build: it must say "no difference". A box that holds only a clock or age word is shot again within the same minute, never waved through.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The files move, code unchanged | 2 |
| B | The sheets are split per section | 3 |
| C | Proof and notes | 2 |

One branch, one PR, commits in this order. Build items:
- A1 the layout test (first commit, failing). A2 `git mv` of the files in the tree above; only import paths change.
- B1 `style.css` into `shared/base.css`, `frame.css`, `parts.css`, `skeleton.css`. B2 `board.css` and `cards.css` into the section sheets, shared classes (`.btns`, `.err`, `.cmd`, `.more`, `.when`, `.empty`, `.pill`, the `.chip` extras) into `parts.css`. B3 `.idea-*`, `.head-search`, `.story-copy`, `.window p` to their homes; the one list in `main.jsx`; `npm run build`, both assets committed.
- C1 the four proofs, results in the PR text, the after pictures on the story. C2 `docs/rules/dashboard-look.md` paths and one line on where a new file goes; `docs/changes/1150-section-folders.md`.

## Product or this repo
| Change | Which |
|---|---|
| `scripts/dashboard/assets/app.css` (rule order), `app.js` (unchanged) | product |
| `dashboard-src/`, `test/`, `docs/` | this repo only: an install does not copy them |

## Reuse
- `trickster shot` and `shot --diff` (`scripts/lib/browser.js`, `picture-diff.js`); the build test in `test/unit/dashboard-build-rules.test.js`; `sources()` in `test/helpers/new-sources.js` reads sub-folders already.
- New: one layout test. The rule-order comparison is a throwaway script, not committed.

## Touches
| What | Files |
|---|---|
| Moved | `dashboard-src/board/` files named in the tree, `dashboard-src/board/words.js`, `dashboard-src/board/queue.js`, `dashboard-src/story/Copy.jsx` |
| Split or removed | `dashboard-src/style.css`, `dashboard-src/board/cards.css` (both gone), `dashboard-src/board/board.css`, `dashboard-src/shared/frame.css`, `dashboard-src/story/story.css` |
| Import paths or rules added | `dashboard-src/main.jsx`, `dashboard-src/router.jsx`, `dashboard-src/board/Board.jsx`, `dashboard-src/board/data.js`, `dashboard-src/checks/*.jsx`, `dashboard-src/checks/data.js`, `dashboard-src/checks/checks.css`, `dashboard-src/story/*.jsx`, `dashboard-src/shared/story-parts.css` |
| Built | `scripts/dashboard/assets/app.css`; `scripts/dashboard/assets/app.js` stays byte equal |
| Notes | `docs/rules/dashboard-look.md`, `docs/changes/1150-section-folders.md` (new) |
| New test | `test/dashboard/section-folders.test.js`: the dashboard lane's `test/dashboard/**` holds it, so `trickster.config.json` is not edited |
| Old tests that name these paths, unchanged | `test/helpers/new-sources.js`, `test/unit/dashboard-build-rules.test.js`, `test/unit/dashboard-new-rules.test.js`, `test/unit/dashboard-new-board.test.js` (`shared/controls.json`), `test/unit/story-pipeline-rules.test.js` (`shared/pipeline.js`), `test/journeys/new-finish-edges.test.js` (the two asset names) |
| Lanes | dashboard, and those the assets select |

In flight:

| PR or story | Shared file | Order |
|---|---|---|
| PR 591 (dashboard port, #1065) | none; its `ui.files` keeps `dashboard-src/**` and `scripts/dashboard/assets/**`, so this stays a screen story | 591 first |
| PR 575 (test move, #1135, draft) | `dashboard-src/board/Board.jsx`, one comment line; it moves tests named above | either; the later one merges main |
| Plan panel parts B to D (#1096) | `board/Board.jsx`, `board/data.js`, every Plan file, both assets, `dashboard-look.md` | this first |
| Board stages (#965), Checks look (#1018), Board strips (#1019), Board top (#1016) | the files of their section | this first |

## Alternatives and non-goals
- Not chosen: each section file imports its own sheet. The order of rules would follow the import graph, and a new import could change a colour.
- Not chosen: byte-equal `app.css` by cutting the sheets only at today's borders. Columns would need two sheets and shared classes would stay in Needs.
- Not included: CSS modules, a naming scheme, new shared parts, removing unused rules (`.cmd` has no user; it moves as it is and goes on the Dashboard punch list), server files in `scripts/dashboard/`, renaming `Strips.jsx`.

## Threat model
No new input, address, write or right. The built script stays byte equal, so nothing that runs in the page changes.

## Design probe
Uncovered: a class added to the wrong sheet: a review point, no test → Not included
General form: a section is a folder with its code, sheet and pure data; pages and Board sections follow the same rule.
Wins: the Plan panel, Checks and Board stories stop sharing sheets; a section can be redrawn by replacing one folder.
Cost: one build and about 15 picture pairs; open branches that edit `dashboard-src/` must follow the move once.
Changeability: a new section is one folder and one line in `main.jsx`; allowed links between sections are one list in the test.

## Rollout
One PR after PR 591 and before any other dashboard build. No config or state format change, no migration. Undo: revert the PR. A branch open across the move merges main; git follows the renamed files, but edits to `style.css`, `board.css` or `cards.css` are placed by hand.

## Contract
Kept: the two asset names and addresses, `npm run build`, every `data-*` hook, class name and control row. Changed: source paths under `dashboard-src/` only, read by the files in Touches.

## Test plan
Journey section-folders-layout (test/dashboard/section-folders.test.js), fails today:
  1. each folder of Spec value 1 exists and holds a sheet; no sheet stands directly in `dashboard-src/`
  2. every sheet is imported once, by `main.jsx`, in the order of Spec value 3
  3. every import between sections is one of the four links of Spec value 5; a made-up fifth is named
Journey section-folders-same-build (test/unit/dashboard-build-rules.test.js), exists, passes before and after:
  1. the committed assets equal what the sources build; an install has them without `dashboard-src/`
  2. by hand, once: `app.js` byte equal, the rules of `app.css` equal when sorted, the pairs that changed order checked in the page
Journey section-folders-same-screens (the dashboard lane and the picture pairs):
  1. the existing Board, Plan, Checks and story window journeys pass unchanged
  2. every pair of the picture table says "no difference"
Test files: `test/dashboard/section-folders.test.js`, `test/unit/dashboard-build-rules.test.js`

## Open questions
1. What does "data apart" cover?
   - (Recommended) `board/data.js` stays one file beside `Board.jsx`, apart from code and styles: the Board reads most of it, and `app.js` stays byte equal.
   - Its functions are divided over the `needs`, `columns` and `tools` folders: fuller split, but Done then imports from Columns and `app.js` is no longer byte equal (tried).
   - Also the server's files in `scripts/dashboard/`: a much larger change that belongs in its own story.
2. What is the confirmed target of a change that must not be seen?
   - (Recommended) three pictures of today's screens (Board with the Plan open, story window, Checks), committed as `docs/specs/pictures/dashboard-section-folders-1.png` to `-3.png`; the owner confirms "stays exactly like this". The gate works as it is.
   - The gate learns a "no visible change" line first: a separate product story that must land before this one.

## Critique

## Status
Drafted 21-12 on main 5c943acd. The move was tried in a throwaway copy, results in the proof table. Not critiqued, no target pictures yet, open questions 1 and 2 unanswered, no tests. Next: the critic, the before pictures, the Q&A.
