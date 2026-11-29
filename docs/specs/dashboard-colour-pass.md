# Dashboard colour pass and Board interaction rest (stories #237 and #238, owner Q&A 27-11)

Targets: `docs/specs/pictures/dashboard-part3-1.png@1448485`, `-2.png@327ff14`, `-3.png@35dd898`, `-4.png@f98878a`,
  `-5.png@2383979`, `-6.png@7b6cb0e` (owner confirmed)
Changed by #342 (`docs/specs/board-redesign.md`, part 1): the Running now strip, the pipeline line and the Needs you
strip give way to the In flight band (running checks, ships and trains: graph and live console), the rail (agents and
last runs, Waiting first use), the stage bar with its legend and the header's needs-you popover; Flat is the default.
Fix and Chore chips are neutral (`--kind-fix` is `--muted`); another kind has no chip.

The targets were confirmed for part 3; the reference dashboard was compared side by side (ux-reviewer 27-11).

One round, one branch and one PR; it also closes #251 (the panel drawn under the column heads) and #257 (kbd chips).
Already at parity, no work: the stage id pill and glyph, the `you` badge and edge, tag chips, check dots, agent role
colours, column heads, folded empty columns. `dashboard-part3.md` is changed to match each ruling below.

## Owner rulings (27-11)

- Kind: a chip per kind (issue #44), not the reference dashboard's muted text, on Board cards and Done cards. Tokens in `tokens.js` and
  `look.css`: `--kind-feature` = `--accent`, `--kind-fix` = `--red`, `--kind-docs` `#2fb5a5`, `--kind-other` = `--muted`
  (Chore, Other and every extension kind). The chip has the tag chip's shape: text and a 40% border in its colour, no fill.
- Step progress on cards stays the text `☑ d/t`; #222 keeps its sub-story bar but no step bar on cards.
- The PR dot follows the PR's GitHub CI state; the local check stays in the check dots (see "GitHub PR read").
- Drag to rank in Next: not built (the part 3 decision stands).
- The Checks sub-tabs and the GitHub banner with Retry move to #239 (part 5); #239 reuses the GitHub PR read below.

## GitHub PR read (new, server side)

- The server reads open PRs with `gh pr list --state open --json number,statusCheckRollup` (the fields
  `scripts/story/orchestrate.js` reads), through the async gh helper, at start and then every 60 s while a stream is
  open; never per render. The result is cached in memory as `state.prs = [{ number, ci }]`.
- `ci` per PR, with `needs-you.js`'s `ok` rule: any failed, cancelled or timed-out check → `failure`; else any queued or
  in-progress → `pending`; all ok → `success`; no checks → `none`. gh missing, an error, a timeout (10 s) or an origin
  that is not github.com → every PR `unknown`.
- A card's PR dot: `success` `--green`, `failure` `--red`, `pending` `--amber`, `none` `--faint`, `unknown` `--faint`
  with `title` `CI state unknown`. A PR not in the open list (merged or closed) shows `--faint`.
- A change of any PR's `ci` changes the data signature, so the parts holding those cards redraw.

## #237 colour pass

1. Run chips (Running now, Last runs; issue #14): `title="<Stage label> · #<id> <title>"` (the registry label), and a
   help line under the Running now title, `Chip colour = the story's stage` (`--faint` 11px). Closes #14.
2. The column-head label colour `#b4bac4` (`board.css`) becomes the token `--colhead` (same value).
3. A `kbd` inside an accent button (`+ Idea`, `Send` with `Ctrl Enter`): `--bg` ink on `rgba(255,255,255,.55)`, as the reference dashboard.
4. Lane-head bar: one rounded segment per story, about 20x6px, in its stage colour (`dashboard-part3-3.png`).
5. The open story panel sits above the sticky column heads (z-index).
6. After merge: the Done days sit side by side as columns that wrap to the next row (`?older=1` included).
7. The kind chip and the PR dot as ruled above.

## #238 Board interaction rest

1. The On hold line is always drawn, `On hold · 0` included, folded; its count links to `?col=hold`.
2. The Checks page draws no Board filter row (All, Mine, Codex, Main story); other pages keep what they draw today.

## Compare list (screenshot against the targets)

Kind chip; column-head label colour; kbd on accent buttons; lane-head segments; the panel above the column heads;
Done day columns; the On hold line at 0.

## Not included

Drag to rank; Checks sub-tabs and the GitHub banner (#239); the "changed by you" card line (#75); clickable area chips.

## Test plan

Tests in `test/dashboard-colour-pass.test.js` (each fails today for the missing behaviour; a fake gh, never the real one):
1. A card of each kind (feature, fix, docs, chore, an extension kind) carries its kind chip with `--kind-<k>`
   (`other` for chore and extension kinds); a Done card too. `look.css` and `TOKENS` define the 4 kind tokens and
   `--colhead`; `board.css` holds no `#b4bac4`.
2. GitHub PR read: a fake gh answering each rollup gives `success` / `failure` / `pending` / `none`; gh failing or
   missing gives `unknown`; one gh call per refresh for a Board with many PR cards.
3. A card's PR dot follows `ci` whatever its last local check says; `unknown` carries `title` `CI state unknown`.
4. A run chip in Running now and Last runs has `title` `<Stage label> · #<id> <title>`, escaped.
5. A lane head draws one bar segment per story with its stage colour class.
6. The Board with no held story draws `On hold · 0` linking `?col=hold`; the Checks page draws no Board filter row.
Visual-only (screenshot): kbd ink, panel above the column heads, segment size, Done day columns side by side.

## Status

Spec agreed 27-11, spec review gaps settled the same day. Tests first: the branch's commit "Tests first: #237/#238
colour pass and Board interaction rest (failing)" (10 failing: 7 in `test/dashboard-colour-pass.test.js`; rewritten:
parity B1 `--colhead`, N2 dot `--faint` without a github.com origin, On hold drawn at 0; removed: parity B7, Done days
stacked, now a screenshot check). Built: the GitHub PR read in `scripts/dashboard/prs.js` (the server refreshes it;
cards read `state.prs`), kind chips, run chip titles, lane segments, `On hold · 0`, the Checks head as its own part
`head-bare` (no filter row, so a live swap never brings it back); screenshot-checked against picture 1: the Running
now chips take the stage colours and glyph (the help line's promise), and the column heads stick again (their part
wrapper is `display:contents`), so the panel is checked above them. Review next.
