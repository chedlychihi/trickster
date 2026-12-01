# Screen targets in one sitting: values and tests (story #343)

The values and the Test plan of [screen-targets](screen-targets.md); the flow and parts are there.

## Spec values

- `trickster shot` usage (help line and `USAGE`):
  `trickster shot <url> <out.png> [<url> <out.png>]… [--width N] [--height N] [--mobile] [--selector "<css>" |
  --clip x,y,w,h] [--compare <target.png> [--story <id> --label "<text>"]]`.
  - Capture: one CDP session per call (`--remote-debugging-pipe`): device metrics `{ width, height, deviceScaleFactor:
    1, mobile }`, navigate, the load event, `document.fonts.ready` and two animation frames (the page settles), then
    `Page.captureScreenshot` (`format: "png"`, `captureBeyondViewport: true`, a clip). No `--screenshot` or
    `--window-size` flags any more.
  - Height: without `--height` the page's measured height (at most 20000, today's cap); `--height N` sizes the
    viewport, so the picture is exactly N tall (documented in the help line). The viewport is the picture: no window
    chrome, so no ~100 px short window.
  - Mobile: `--mobile`, or any width under 512, sets `mobile: true` (a real narrow viewport, no 512 px floor).
  - `--selector "<css>"`: the first matching element's box (`getBoundingClientRect` plus scroll) after the settle;
    none: `no element matches <css>`, exit 1, no png. `--clip x,y,w,h`: four non-negative integers, w and h at least
    1, inside the page; outside: `--clip outside the page (<w>x<h>)`, exit 1. Both together: the usage line, exit 1.
  - Batch: pairs `<url> <out.png>`; the flags apply to every pair; one browser and one temp profile for the call;
    each pair prints `shot: <path>` or `trickster shot: <url>: <error>`; exit 1 when any pair failed, the others
    kept. An odd count of arguments: the usage line.
  - No new flag: the same picture as today for the screenshot lane (`scripts/lanes/shoot.js` calls `takeShot`
    unchanged); its journeys keep passing.
- Allow list (`scripts/lib/shot-allow.js`, `allowedUrl(url, references) → null | refusal`):
  - always allowed: `file:` URLs; `http:`/`https:` on `localhost`, `127.0.0.1`, `[::1]` and `*.localhost` (the
    project's own pages, the lane, the drafts);
  - a remote page: `https:` only (`only https for a remote page: <url>`), and its host is a picked reference's host:
    the host of a config `references[].link` with a leading `www.` dropped, or a subdomain of it; else
    `<host> is not a picked reference (trickster references add <name> --link https://<host>)`;
  - after the load, the main frame's URL is checked again: a redirect to another host is refused
    (`<url> went to <host>, not a picked reference: no picture`) and no png is written;
  - resources a page loads from other hosts (fonts, a CDN) are not checked: the rule is about the page shot.
- `--compare <target.png>`: after the shot, a side-by-side picture `<out>-compare.png`: left the built picture
  captioned `built`, right the target captioned `target: <file name>`, 16 px apart, top-aligned, width the sum, height
  the taller one plus the caption row, white background. Made as a temp HTML page (folder under `os.tmpdir()`, removed
  after) of the two files by `file:` URL, shot by the same capture. With `--story <id> --label "<text>"` it goes on the
  story through `story picture --label "<text>" --replace`. Label convention: `<screen> <width>: built vs target`.
- `trickster story picture <id> <file> [--label "<text>"] [--replace]`: a label is 1-120 characters, one line; with
  `--label` exactly one file (more: `one file per --label`, exit 1); `--replace` needs `--label`, removes the story's
  pictures with that exact label and deletes their files when they lie inside `<state>/pictures/` (a path outside is
  only unlisted), in the same locked change as the new one; a missing file: today's `No file <file>`. `story show`
  prints `<label>: <path>` for a labelled picture; the dashboard panel already shows labels.
- `trickster story show <id> --json`: the stored story as one JSON object (details, steps, log, pictures with label,
  link), pretty-printed; an unknown id: today's error, exit 1. Agents read stories with it (no multi-line `node -e`).
- `trickster story list --first-use`: the stories whose latest `first-use` fact is `waiting` (any stage, Done
  included), one line each `#<id> (<title>) · <Try text>`; none: `No story waiting first use`.
- `ui.tokens` (config, `scripts/lib/config.js` `ui` object): a string path relative to the repository root, inside it
  (`isInside`), ending `.css`, `.js` or `.cjs`; else refused naming the key, as every `ui` key. `FORMAT` becomes 8.
- Migration step (`scripts/lib/migrations.js`), `to: 8`: `config(raw)` returns the config unchanged; `notice(raw)`:
  a config with `ui` and no `ui.tokens` → `ui.tokens: name the file holding your screen tokens so drafts load it
  (trickster mockup init)`; without `ui` → null. This repository's `trickster.config.json` goes to `version` 8 with
  `ui: { "tokens": "scripts/dashboard/tokens.js", "files": ["scripts/dashboard/**"] }` in the same PR (owner 01-12:
  dashboard changes need confirmed targets).
- Reference pictures: `docs/references/<name>/<part>-<n>.png`, live shots and the researcher's fetched pictures alike;
  `docs/references/*/` is gitignored (owner 01-12): `trickster setup` writes that `.gitignore` line beside the state
  folder's, `trickster doctor --setup` flags it missing, and this repository's `.gitignore` gains it. The reference
  file (`docs/references/<name>.md`, committed) keeps the page link and the one line on what is better there.
- Drafts: the drafter writes kit, drafts and crops in its own worktree or scratchpad; only finals and compares reach
  the story, through `story picture --label` (the main checkout's state from any worktree). Tracked
  `docs/pictures/<id>/` folders already in a repository stay as they are.
- Parity check (this repository only, no core change): a `lane` extension `parity-owners` in `trickster.config.json`,
  `command` `node docs/tools/parity-owners.js`, `files` `["docs/parity.md", "docs/tools/**"]`. The script reads each
  `docs/parity.md` row whose status word is `missing` and whose Story cell names `#<id>`, reads that story with
  `trickster story show <id> --json`, and exits 1 listing `row <n>: missing, owner #<id> is Done` for each.
- `trickster mockup init <dir>` (`scripts/lib/mockup.js`): creates `<dir>` when absent and writes two files only:
  - `tokens.css`: for a `.css` tokens file one line `@import url("<relative path from dir to the file>");` (the
    file itself is loaded, nothing copied); for a module, the CSS text of its exported `rootCss()` when it is a
    function, else `:root { --<name>: <value>; … }` from its exported plain object of strings (`TOKENS` or the
    default export); its first line `/* generated from <file> by trickster mockup init: run it again after a token
    change */`;
  - `shell.html`: a page shell (`<meta charset>`, viewport, `tokens.css` linked, a `<main>`, the neutral defaults of
    rule `web-design`: 4 px grid, type scale), with no project word.
  Refusals: `ui.tokens is not set: name the file holding your screen tokens (a .css with :root, or a .js module)`;
  `ui.tokens <file> not found`; `<file> exports neither rootCss() nor a token object`. A second run rewrites both.
- Targets by label (`scripts/lib/ui-targets.js` `readTargets(specText, root, { story })`), the `Targets:` line:
  `Targets: story #<id> "<label>"@<sha7>, "<label>"@<sha7> (owner confirmed)`. `<sha7>` is the first 7 characters of
  `git hash-object` of the stored picture when the owner confirmed it (today's rule). Each label is the story's
  newest picture with exactly that label. A label not on this clone's story (or the story absent) → `{ skip:
  "<label> is not on story #<id> in this clone: the target check is skipped" }`; the card brief prints it as a notice
  and goes on (owner 29-11). A SHA that differs → today's `changed since confirmed` refusal. The committed-path form
  stays valid for older specs, and a line may not mix the two forms (`mixed Targets forms`).
- `## Target checklist` (in the spec, after `## Spec values`), one line per element of each final:
  `- <target label> · <element> · <size> · <place>`; the reviewer adds ` → same | differs: <what>` from the compare
  picture; the builder never fills it. The card-reviewer's "Matches the targets" table stays as it is.
- The remarks round (orchestrate `notice.md`): after the owner's Look OK, one question "Merge as is / Remarks";
  remarks become steps on the story, each fixed (behaviour tests first) before the merge.
- `rules/screen-targets.md` headings: `## Scope`, `## Ready`, `## Critique`, `## References`, `## Pick format`,
  `## Drafts`, `## Compose and save`, `## After the build`; at most 150 lines; no sentence of 8+ words that another
  product file has (`test/fewer-tokens.test.js`).
- ux-reviewer modes, one line each in `agents/ux-reviewer.md` (at most 40 lines): critique (part by part, the
  six aspects, the at-a-glance line), reference (2-3 per part, labelled, live shots or the researcher's fetched
  pictures, never drawn from memory; login pages only redrawn, in the product's layout, density and colours, never the
  project's tokens; visibly different per part, else `<part>: fewer than 2 real options`; every picture looked
  at), draft (2 strong choices from the picks, every state the spec lists, every shot looked at
  before the report), compose (finals, the target checklist).
- Lanes (`trickster.config.json`, `command` and `files`): `test/screen-targets-shot.test.js` and
  `test/screen-targets-rules.test.js` in lane `lib`; `test/screen-targets-docs.test.js` and `test/parity-owners.test.js` in lane `docs`;
  `test/journeys/story.test.js` stays in lane `story`. `test/merge-train.test.js` names every test file.

## Test plan

Failing first: each file below fails today because the flag, command, key, step or text is missing.

Journey shot (`test/screen-targets-shot.test.js`, the fake browser `test/helpers/fake-browser.js` gains
`Page.captureScreenshot`, the selector box and the main frame's final URL; temp folders with spaces and non-ASCII
letters; every fake pid stopped):
  1. `shot <file-url> <out>` with no new flag → one capture message, the png written, the same size as today's.
  2. `--selector ".card"` → the capture's clip is the fake's box; `--clip 0,0,200,100` → that clip.
  3. `--mobile`, and `--width 390` alone → device metrics with `mobile: true` and width 390.
  4. `--height 900` → device metrics height 900 and the clip height 900.
  5. Batch of 3 pairs, the second page failing → 2 pngs, 2 `shot:` lines, 1 error line, exit 1, one browser started.
  6. Refused: a remote `https://` host not in `references` → exit 1, the refusal text, no browser started, no png.
  7. Refused: `http://` on a picked host → `only https for a remote page`. A picked host's subdomain → allowed.
  8. Refused: the fake reports a final URL on another host → the redirect refusal, no png.
  9. Refused: `--selector` matching nothing; `--clip` outside the page; `--selector` with `--clip` → exit 1, no png.
 10. `--compare <target>` → `<out>-compare.png` written; the temp compare folder is gone after.
 11. `--compare` with `--story` and `--label` twice → one picture with that label on the story, the first file gone.
Rules (`test/screen-targets-rules.test.js`, no process):
  - `allowedUrl`: file, localhost, 127.0.0.1, [::1], `*.localhost`; https picked host, `www.` dropped, subdomain;
    http remote; unpicked host; an unparsable URL.
  - Config: `ui.tokens` `.css`, `.js`, `.cjs` accepted; another extension, an absolute path, `../x.css` refused naming
    the key; `FORMAT` 8; the step `to: 8` leaves the config unchanged and its notice names `ui.tokens` only when `ui`
    is set without it; this repository's `trickster.config.json` is version 8 with `ui.tokens`.
  - Mockup kit (temp folder): a `.css` file → `tokens.css` is the one `@import` line, nothing else copied; a module
    with `rootCss()` → its text; a module with a token object → `--name: value` lines; unset, missing, no export →
    each refusal word for word, no file written; `shell.html` links `tokens.css`; a second run rewrites both.
  - `readTargets` by label: present with the right SHA → the pictures; a label absent → `skip` with the notice; a
    SHA changed → `changed since confirmed`; mixed forms → `mixed Targets forms`; the path form unchanged.
  - The card brief (`scripts/story/cards.js`) with a `skip` → the notice line and a brief (exit 0).
Story CLI (`test/journeys/story.test.js`):
  - `story picture <id> <png> --label "Board 1440: final"` → stored with the label; `story show` prints it.
  - `--label` with two files → `one file per --label`, nothing stored; `--replace` without `--label` → refused.
  - `--replace` → the older picture with the label unlisted and its file deleted; a picture with another label kept.
  - Race: two `--replace` runs of one label at once → exactly one picture with it, no orphan file in `pictures/`.
  - `story merge` keeps labels (`scripts/story/extras.js`).
  - `story show <id> --json` → parses, has `steps`, `log`, `pictures[].label`; unknown id → exit 1.
  - `story list --first-use` → a Done story whose latest fact is `first-use waiting` listed; one marked done not.
This repository and setup (`test/screen-targets-rules.test.js`):
  - `trickster.config.json` has `ui.tokens` `scripts/dashboard/tokens.js` and `ui.files` `scripts/dashboard/**`, and
    the `parity-owners` lane extension; `.gitignore` ignores `docs/references/*/` (`git check-ignore`).
  - `trickster setup --answers` in a fresh temp repository writes the `docs/references/*/` line once (a second run
    adds none); `trickster doctor --setup` names it when missing.
Parity owners (`test/parity-owners.test.js`, lane `docs`, this repository's own): `missingOwners(parityText,
  stageOf)` → a `missing` row owned by a Done story listed with its row; a `done` row, a row without `#<id>`, and a
  missing row whose story is open not listed; the script exits 1 with the listed lines, 0 with none.
Docs (`test/screen-targets-docs.test.js`; `test/phase4b-docs.test.js` RULES list gains `screen-targets`):
  - `rules/screen-targets.md`: its headings, at most 150 lines; names 2-3 reference pictures per part, 2 strong
    choices, "redrawn from" for login pages only with "never the project's tokens", the researcher's fetched
    pictures (WebFetch), "fewer than 2 real options", the pick format (part, where each choice sits, one choice per option, no combinations,
    no Recommended), every state the spec lists, every picture looked at before the report.
  - `skills/feature-build/SKILL.md` no longer says "never 2-3 options" and names rule `screen-targets`.
  - `rules/feature-spec.md` no longer names `-option-N.png` nor "Never generate mock-up code"; its template shows the
    label form of `Targets:`; the Checklist names `## Target checklist`.
  - `agents/ux-reviewer.md` names the four modes and rule `screen-targets`, no longer "2-3 target options"; at most
    40 lines. `agents/card-reviewer.md` names `--compare` and `## Target checklist`.
  - `rules/visual-templates.md` no longer says "the recommended one first"; `skills/orchestrate/notice.md` names the
    remarks round after Look OK; neutral words only (`test/phase1-neutral.test.js`).
Unchanged: `test/journeys/shot.test.js`, `test/journeys/ui-look.test.js`, `test/target-compare.test.js` and the
  lanes' journeys pass without edits (the no-flag picture and the path form of `Targets:`).
Not testable by a test: what a picked product's page looks like, the drafts' quality, the owner's picks.
Test files: `test/screen-targets-shot.test.js`, `test/screen-targets-rules.test.js`, `test/screen-targets-docs.test.js`,
  `test/journeys/story.test.js`, `test/phase4b-docs.test.js`, `test/parity-owners.test.js`, `test/helpers/fake-browser.js`.
Runs: `test/helpers/**` and `scripts/lib/**` change, so `npm test` runs once more with `TEMP`/`TMP` on an 8.3 short
  path (CLAUDE.md) before the push.
The real run (each part): through Claude Code in this repository, one screen story from references to saved targets:
  the reference pictures per part shown before each question, a pick, two drafts on `scripts/dashboard/tokens.js`
  with every state, a per-part pick, the finals on the story with labels and the `Targets:` line; after a build, the
  compare picture on the story replaced by the next one, and the remarks round after Look OK.
