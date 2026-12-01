# Screen targets in one sitting: values and tests (story #343)

The values and the Test plan of [screen-targets](screen-targets.md); the flow and parts are there. The page and image
gates and their attack tests: [screen-targets-security](screen-targets-security.md).

## Spec values

- `trickster shot` usage (help line and `USAGE`):
  `trickster shot <url> <out.png> [<url> <out.png>]… [--width N] [--height N] [--mobile] [--selector "<css>" |
  --clip x,y,w,h] [--compare <target.png> [--story <id> --label "<text>"]]`.
  - Capture: one CDP session per call (`--remote-debugging-pipe`): device metrics `{ width, height, deviceScaleFactor:
    1, mobile }`, `Fetch` on Documents (the page gate), navigate, the load event, `document.fonts.ready` and two
    animation frames (the page settles), the main frame's URL checked, then `Page.captureScreenshot` (`format:
    "png"`, `captureBeyondViewport: true`, a clip). No `--screenshot` or `--window-size` flags any more.
  - Height: without `--height` the page's measured height (at most 20000, today's cap); `--height N` sizes the
    viewport, so the picture is exactly N tall (documented in the help line). The viewport is the picture: no window
    chrome, so no ~100 px short window.
  - Mobile: `--mobile`, or any width under 512, sets `mobile: true` (a real narrow viewport, no 512 px floor).
  - `--selector "<css>"`: the first matching element's box (`getBoundingClientRect` plus scroll) after the settle;
    none: `no element matches <css>`, exit 1, no png. `--clip x,y,w,h`: four non-negative integers, w and h at least
    1, inside the page; outside: `--clip outside the page (<w>x<h>)`, exit 1. Both together: the usage line, exit 1.
  - Batch: pairs `<url> <out.png>`; the flags apply to every pair; one browser and one temp profile for the call;
    each pair is checked by the page gate and prints `shot: <path>` or `trickster shot: <url>: <error>`; exit 1 when
    any pair failed, the others kept. An odd count of arguments: the usage line.
  - The screenshot lane (`scripts/lanes/shoot.js`) calls `takeShot` unchanged: the same file name and a png; the
    height is now the page's measured height exactly (the short window is gone), which its journeys accept.
- `--compare <target.png>`: after the shot, a side-by-side picture `<out>-compare.png`: left the built picture
  captioned `built`, right the target captioned `target: <file name>` (escaped), 16 px apart, top-aligned, width the
  sum, height the taller one plus the caption row, white background. Made as a temp HTML page (folder under
  `os.tmpdir()`, removed after) of the two files by `pathToFileURL`, shot by the same capture. With `--story <id>
  --label "<text>"` it goes on the story through the picture code in-process (`--replace`). Label convention:
  `<screen> <width>: built vs target`.
- `trickster story picture <id> <file> [--label "<text>"] [--replace]`: copies the file (the source stays; a source
  that is a link is refused). A label is 1-120 characters with no Unicode Cc (newline, NUL, DEL, C1 included), Zl, Zp or bidi control (U+202A-202E, U+2066-2069), and no `"`; with `--label`
  exactly one file (more: `one file per --label`, exit 1); `--replace` needs `--label`, unlists the story's pictures
  with that exact label, of that story only, and deletes their files only when `path.relative(real <state>/pictures, real path)` is not empty, not absolute and does not start with `..` (a sibling folder with the same prefix, the folder itself, a link out stay), in the same locked change as the new one, after the new copy is accepted (a refused or missing source leaves the old picture listed and on disk); a missing file: today's `No file <file>`. `story show` prints `<label>:
  <path>`; the dashboard panel already shows labels (escaped).
- `trickster story show <id> --json`: the stored story as one JSON object (details, steps, log, pictures with label,
  link), pretty-printed; an unknown id: today's error, exit 1. Agents read stories with it (no multi-line `node -e`).
- `trickster story list --first-use`: the stories whose latest `first-use` fact is `waiting` (any stage, Done
  included), one line each `#<id> (<title>) · <Try text>`; none: `No story waiting first use`.
- Code size: `scripts/story/cli.js` (207 lines) hands `picture`, `show --json` and `list --first-use` to a new
  `scripts/story/picture-cli.js`; `scripts/lib/config.js` (259) gets `ui.tokens` inside its existing `ui` line and
  `FORMAT` 8 on line 8, or moves the `ui` schema to `scripts/lib/config-ui.js` (as `config-planner.js`);
  `bin/trickster.js` (206) gains one dispatch line and one help line for `mockup`.
- `ui.tokens` (config): a string path relative to the repository root, inside it (`isInside`), ending `.css`, `.js`
  or `.cjs`; else refused naming the key. `ui.reference` (existing) is asked in step 1 too.
- Migration step (`scripts/lib/migrations.js`), `to: 8`: `config(raw)` returns the config unchanged; `notice(raw)`:
  a config with `ui` and no `ui.tokens` → `ui.tokens: name the file holding your screen tokens so drafts load it
  (trickster mockup init)`; without `ui` → null. This repository's `trickster.config.json` goes to `version` 8 with
  `ui: { "tokens": "scripts/dashboard/tokens.js", "files": ["scripts/dashboard/**"] }` (owner 01-12).
- Setup's `ui` write path (`scripts/install/setup.js:40-41`, the answers' `extras.ui`; shape check `:103-110`):
  `extras.ui` is an object with any of `command`, `url`, `files`, `tokens`, `reference`, or `false`; any other key (`lookStep`, `uxReviewer`, `browser`, `screenshotLane`) is refused naming it, nothing written. A
  `screenshotLane` is written only when both `command` and `url` are given (else the current lane is kept, or none);
  each other key given replaces the current one, a key set to `null` is removed, a key not given is kept; `extras`
  without `ui` keeps the current `ui` (today it is deleted); `extras.ui: false` removes `ui`. `setup --detect`
  (`:97`) sends the current `ui`'s keys, or `false` for a project without a UI; `skills/setup/SKILL.md` (lines 13
  and 56) sends `false` when the owner says no UI. Step 1 starts from `setup --detect`'s answers and changes only
  `extras.ui`. Changed tests: `test/journeys/setup.test.js`, `test/dev-pin.test.js`, `test/workflow-wired-in.test.js`
  (their `extras` fixtures). So a re-run of setup on `ui { tokens, files }` with no lane keeps it and validates.
- Reference pictures: `docs/references/<name>/<part>-<n>.<ext>`, from `trickster shot` or `trickster references
  picture` only; `docs/references/*/` is gitignored (owner 01-12): `trickster setup` writes that line beside the
  state folder's (`gitignore(top, line)` generalised); `trickster doctor --setup` warns, never fails, without it
  (`Fix: add docs/references/*/ to .gitignore`), and only when `ui` is set, `references` is not empty or
  `docs/references/` exists (`trickster update` does not re-run setup, so existing projects get this warning); this
  repository's `.gitignore` gains it. The reference file (committed) keeps each link and its line.
- Researcher (`agents/researcher.md`): the main conversation starts it before the ux-reviewer's reference mode, with
  the part names (slugs, below). Image research within a budget: it searches docs, changelogs, blogs and press kits
  for real pictures of the product's screens and adds `## Pictures` to its one file: `- <part> · <image URL> ·
  <page it came from> · <what it shows>`, at most 4 per part; it never saves a picture.
- Part names: the critique (or the spec's Flow) names the parts; the main conversation turns each into a slug
  (`^[a-z0-9][a-z0-9-]{0,39}$`, lower case, other characters to `-`) used by the researcher, the image gate and the
  labels. `<name>` is the picked reference's name as the config holds it.
- Drafts: the drafter writes kit, drafts and crops in its own worktree or scratchpad; only finals and compares reach
  the story, through `story picture --label` (the main checkout's state from any worktree). Tracked
  `docs/pictures/<id>/` folders already in a repository stay as they are.
- Parity check (this repository only, no core change): a `lane` extension `parity-owners` in `trickster.config.json`,
  `command` `node docs/tools/parity-owners.js`, `files` `["docs/parity.md", "docs/tools/**"]`. The script reads each
  `docs/parity.md` row whose status word is `missing` and whose Story cell names `#<digits>`, reads that story with
  `trickster story show <id> --json` (an argument array), and exits 1 listing `row <n>: missing, owner #<id> is Done`.
- `trickster mockup init <dir>` (`scripts/lib/mockup.js`): creates `<dir>` when absent and writes two files only:
  - `tokens.css`: for a `.css` tokens file one line `@import url("<file: URL>");`, the URL from `pathToFileURL` of
    the tokens file in the caller's own checkout (percent-encoded, so spaces, non-ASCII letters and another drive
    work) and escaped as a CSS string; for a module, the CSS text of its `rootCss()` when it is a function, else
    `:root { --<name>: <value>; … }` from its exported plain object of strings (`TOKENS` or the export itself). The
    module is loaded in a child `node` (argument array, 10 s timeout, stopped by pid), never in trickster's process.
    First line: `/* generated from <file> by trickster mockup init: run it again after a token change */`.
  - `shell.html`: a page shell (`<meta charset>`, viewport, `tokens.css` linked, a `<main>`, the neutral defaults of
    rule `web-design`: 4 px grid, type scale), with no project word.
  Refusals: `ui.tokens is not set: name the file holding your screen tokens (a .css with :root, or a .js module)`;
  `ui.tokens <file> not found`; `<file> exports neither rootCss() nor a token object`; the T13-T16 cases of the
  security file. A second run rewrites both files when they carry the generated first line.
- Targets by label (`scripts/lib/ui-targets.js` `readTargets(specText, root, { pictureOf })`; `cards.js` passes
  `pictureOf(storyId, label)`, so the lib never reads the story store): the line
  `Targets: story #<id> "<label>"@<sha7>, "<label>"@<sha7> (owner confirmed)`. `<sha7>` is the first 7 characters of
  `git hash-object` of the stored picture when the owner confirmed it. Each label is the story's newest picture with
  exactly that label. A label not found in this clone → `{ skip: "<label> is not on story #<id> in this clone: the
  target check is skipped" }`; the card brief prints it as a notice and goes on (owner 29-11). A SHA that differs →
  `changed since confirmed`. The path form stays valid; a line may not mix the two forms (`mixed Targets forms`).
- Three lists, three moments: `## Compare list` (before the build: in the screen path each part's pick, `- <part>:
  today <x>, target <choice> → picked (owner DD-MM)`; a small change keeps compare first), the Test plan's picture
  list (the ux-reviewer's spec pass: each state and size to shoot), `## Target checklist` (after the build): one
  line per element of each final, `- <target label> · <element> · <size> · <place>`, the reviewer adding
  ` → same | differs: <what>` from the compare picture; the builder never fills it.
- The remarks round (orchestrate `notice.md`): after the owner's Look OK, one question "Merge as is / Remarks";
  remarks become steps on the story, each fixed (behaviour tests first) before the merge.
- `rules/screen-targets.md` headings: `## Scope`, `## Ready`, `## Critique`, `## References`, `## Pick format`,
  `## Drafts`, `## Compose and save`, `## After the build`; at most 150 lines; no sentence of 8+ words that another
  product file has (`test/fewer-tokens.test.js`). All headings land in part 1 (later parts fill their sections).
- `agents/ux-reviewer.md` (30 lines): the description becomes "Use for a screen story's screen path (critique,
  references, drafts, compose) before its spec is final; also after the card-reviewer …"; lines 13-15 (2-3 options,
  `-option-N.png`, rename) go; four mode lines and one pointer to rule `screen-targets` come; the picture check line
  gains `--compare` and the checklist in place: 32-33 lines. Modes: critique (part by part, six aspects, the
  at-a-glance line), reference (2-3 real pictures per part, visibly different, else `<part>: fewer than 2 real
  options`; never drawn from memory; a refusal reported, never retried another way), draft (2 strong choices from
  the picks, every state the spec lists, every shot looked at before the report; one redraw round per part), compose.
- Lanes (`trickster.config.json` `command` and `files`): `test/screen-targets-shot.test.js`,
  `test/screen-targets-lib.test.js` and `test/reference-pictures.test.js` in lane `lib` (its `files` gain
  `scripts/references/**`); `test/screen-targets-install.test.js` in lane `install` (with the changed `test/journeys/setup.test.js`,
  `test/dev-pin.test.js`, `test/workflow-wired-in.test.js` in their lanes);
  `test/screen-targets-docs.test.js` and `test/parity-owners.test.js` in lane `docs`; `test/journeys/story.test.js`
  in lane `story`; `test/journeys/shot.test.js` keeps its lane `unit` run. `test/merge-train.test.js` names them.

## Test plan

Failing first: each file below fails today because the flag, command, key, step or text is missing. The attack
cases M1-M4 and T1-T19 are listed in the security file and belong to the files named there.

Journey shot (`test/screen-targets-shot.test.js`, the fake browser `test/helpers/fake-browser.js` gains `Fetch`
pauses, `Page.captureScreenshot`, the selector box, a frame URL change and the download call; temp folders with
spaces and non-ASCII letters; every fake pid stopped):
  1. `shot <file-url> <out>` with no new flag → one capture message, a png at `<out>`, device metrics height equal
     to the fake's measured height (no short window); `test/journeys/shot.test.js` still passes.
  2. `--selector ".card"` → the capture's clip is the fake's box; `--clip 0,0,200,100` → that clip.
  3. `--mobile`, and `--width 390` alone → device metrics with `mobile: true` and width 390.
  4. `--height 900` → device metrics height 900 and the clip height 900.
  5. Batch of 3 pairs, the second page failing → 2 pngs, 2 `shot:` lines, 1 error line, exit 1, one browser started.
  6. An unpicked remote host → exit 1, the refusal text, no browser started; `http://` on a picked host → refused;
     a picked host's subdomain → allowed.
  7. `--selector` matching nothing; `--clip` outside the page; `--selector` with `--clip` → exit 1, no png.
  8. `--compare <target>` → `<out>-compare.png`; the temp compare folder is gone after.
  9. `--compare --story --label` twice → one picture with that label on the story, the first file gone.
Lib rules (`test/screen-targets-lib.test.js`, no process except the mockup child):
  - Config: `ui.tokens` `.css`, `.js`, `.cjs` accepted; another extension, an absolute path, `../x.css` refused naming
    the key; `FORMAT` 8; the step `to: 8` leaves the config unchanged and its notice names `ui.tokens` only when `ui`
    is set without it.
  - Mockup kit (temp folder with a space and a non-ASCII letter, the tokens file on another folder): a `.css` file →
    `tokens.css` is the one `@import` line with a percent-encoded `file:` URL; a module with `rootCss()` → its text;
    a token object → `--name: value` lines; unset, missing, no export → each refusal, no file; `shell.html` links
    `tokens.css`; a second run rewrites both.
  - `readTargets` by label with a `pictureOf` stub: present with the right SHA → the pictures; absent → `skip`; a
    SHA changed → `changed since confirmed`; mixed forms → `mixed Targets forms`; the path form unchanged.
Install (`test/screen-targets-install.test.js`, fresh temp repositories):
  - `trickster setup --answers` writes `docs/references/*/` once (a second run adds none); `doctor --setup` warns
    (exit unchanged) naming it when missing in a project with `ui` or references, and says nothing without either.
  - `extras.ui { files, tokens }` and no lane → `ui` without `screenshotLane`, valid; `extras` without `ui` keeps
    it; `extras.ui: false` removes it; `extras.ui.reference: null` removes that key only; `command` and `url` add the
    lane; `setup --detect` on a project without a UI sends `extras.ui: false`.
Story CLI (`test/journeys/story.test.js` for the card brief; the label tests in `test/journeys/story-picture-labels.test.js`, which keeps story.test.js under 260 lines):
  - `story picture <id> <png> --label "Board 1440: final"` → stored with the label; `story show` prints it.
  - `--label` with two files → `one file per --label`, nothing stored; `--replace` without `--label` → refused.
  - `--replace` → the older picture with the label unlisted and its file deleted; another label kept.
  - Race: two `--replace` runs of one label at once → exactly one picture with it, no orphan file in `pictures/`.
  - `story merge` keeps labels; `story show <id> --json` parses with `steps`, `log`, `pictures[].label`; unknown id →
    exit 1; `story list --first-use` lists a Done story whose latest fact is `first-use waiting`, not one marked done.
  - The card brief with a `skip` → the notice line and a brief (exit 0).
Docs and this repository (`test/screen-targets-docs.test.js`; `test/phase4b-docs.test.js` RULES list gains
`screen-targets`):
  - `rules/screen-targets.md`: its headings, at most 150 lines; names 2-3 real reference pictures per part, 2 strong
    choices, `trickster references picture`, "fewer than 2 real options", "never drawn from memory", the pick format
    (part, where each choice sits, one choice per option, no combinations, no Recommended), every state the spec
    lists, every picture looked at before the report, "never retried", "one redraw round per part"; no "redrawn from".
  - `agents/researcher.md` names `## Pictures` and "never saves a picture"; `agents/ux-reviewer.md` names the four
    modes and rule `screen-targets`, not "2-3 target options", at most 40 lines; `agents/card-reviewer.md` names
    `--compare` and `## Target checklist`.
  - `skills/feature-build/SKILL.md` no longer says "never 2-3 options"; `rules/feature-spec.md` no longer names
    `-option-N.png` nor "Never generate mock-up code", shows the label form of `Targets:`, its Screen comparison names
    the skip notice, its Checklist names `## Target checklist`; `rules/visual-templates.md` no longer says "the
    recommended one first"; `skills/orchestrate/notice.md` names the screen path in the chain and the remarks round.
  - This repository: `trickster.config.json` version 8, `ui.tokens` and `ui.files` as above, the `parity-owners`
    lane; `.gitignore` ignores `docs/references/*/` (`git check-ignore`); neutral words (`test/phase1-neutral.test.js`).
Parity owners (`test/parity-owners.test.js`, this repository's own): `missingOwners(parityText, stageOf)` → a
  `missing` row owned by a Done story listed; a `done` row, a row without `#<id>`, an open owner not listed; exit 1
  with lines, 0 with none.
Unchanged: `test/journeys/ui-look.test.js`, `test/target-compare.test.js` and the lanes' journeys pass without edits.
Not testable by a test: what a product's pictures look like, the drafts' quality, the owner's picks.
Test files: `test/screen-targets-shot.test.js`, `test/screen-targets-lib.test.js`, `test/reference-pictures.test.js`,
  `test/screen-targets-install.test.js`, `test/screen-targets-docs.test.js`, `test/parity-owners.test.js`,
  `test/journeys/story.test.js`, `test/phase4b-docs.test.js`, `test/helpers/fake-browser.js`; changed:
  `test/journeys/setup.test.js`, `test/dev-pin.test.js`, `test/workflow-wired-in.test.js`.
Runs: `test/helpers/**` and `scripts/lib/**` change, so `npm test` runs once more with `TEMP`/`TMP` on an 8.3 short
  path (CLAUDE.md) before the push.
The real run (each part): through Claude Code in this repository, one screen story from references to saved targets:
  real reference pictures per part (shots and fetched images) shown before each question, a pick, two drafts on
  `scripts/dashboard/tokens.js` with every state, a per-part pick, the finals on the story with labels and the
  `Targets:` line; after a build, the compare on the story replaced by the next one, and the remarks round.
