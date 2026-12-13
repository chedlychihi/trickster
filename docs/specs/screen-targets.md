<!-- template: spec -->
# Feature spec: screen targets in one sitting (#343)

Feature: a supported path from references to owner-picked target pictures in one sitting: real reference pictures
  per part, a per-part pick, two strong drafts on the project's own tokens, a per-part pick of the drafts, the final
  targets saved on the story, then the build checked against them.
Goal: story #342's targets (29-11) took one sitting but every step needed a workaround (a crop script, a hand-copied
  stylesheet, a shot loop, pictures with no names, picks asked without the picture in view, a builder's wrong "same").
  The screen path of skill `feature-build` turns that sitting into tools and agent text, for any project with a `ui`.
Who: the owner (picks per part, the final OK, the remarks round); the main conversation (runs the path, shows the
  pictures, asks); `trickster:researcher` (image research: names real pictures' URLs); `trickster:ux-reviewer`
  (critique, reference, draft and compose modes); `trickster:card-reviewer` (the target checklist); every project
  with a `ui` config.
Part of: story #343 (4 steps and every gap of its log), before the first project's switch.
Owner decisions: #343 log 29-11 (drafter, reference shots, pick-now, targets on the story, out of git; the spec
  review's 5 findings taken; parts order), steps 1-4, and the answers of 01-12 (binding):
  1. References are real pictures: a `trickster shot` of a picked product's public page (https only, every other
     page refused), or an image found by image research within a budget (the researcher names image URLs from docs,
     changelogs, blogs and press kits; one gated tool fetches them). No picture is ever redrawn from memory.
  2. Before any draft, per part of the screen: 2-3 reference pictures, one line each on what is better there; the
     owner picks per part; then the drafter draws 2 strong choices (never 3) from those picks.
  3. Pick rounds: the part's pictures go into the chat right before each per-part question (no pick page); each
     question says what the part is and where each choice sits in its picture; one choice per option, never a mix.
  4. Drafts load the project's tokens file, named by the new key `ui.tokens`: nothing copied by hand; its migration
     step and this repository's config in the same PR.
  5. All of #343 before the first project's switch, built in ordered parts, the path to saved targets first.
  Round 2 (01-12): this repository's `ui` is `tokens` plus `files` `scripts/dashboard/**`; reference pictures live in
  gitignored `docs/references/<name>/`; the parity check is this repository's extension; only finals and compares go
  on the story; the drafter writes in its own folder.
  Learned in the #404 mock run (01-12, #343 log): the drafter looks at every shot before it reports and draws every
  state the spec lists; its reference redraws per panel came out near-identical, drawn from memory in our tokens
  with our data. So one part's references differ visibly, or the report says `<part>: fewer than 2 real options`.
  Decided by the orchestrator 01-12 after review round 2 (every proposed fix taken): the fetch budget (4 listed per
  part, 4 per call, 3 kept, 40 attempted URLs per story, `--story` required); setup's `extras.ui` semantics from
  `setup --detect`; `doctor --setup` warns only; part 1 split into 1a, 1b, 1c; the image gate's in-process test seam,
  explicit TLS, no proxy; slot reservation and `wx` files; the IPv6 ranges; pinning; header size caps and strict
  signatures; a 20 s total deadline; `allowedUrl` takes the start; the T9-T16 test files.
Values and tests: [screen-targets-values](screen-targets-values.md); the page and image gates:
  [screen-targets-security](screen-targets-security.md).

## Flow (skill `feature-build`, the screen path)

Scope: a new screen or a whole-screen redesign takes steps 1-9. A small screen change (a text, a count, a fix that
keeps the layout) keeps today's path: one drawing, compare first, the owner says what is off (rule `visual-templates`).

1. Ready: the main conversation checks `ui` and the story's area picks (`trickster references list --story <id>`).
   `ui`, `ui.files`, `ui.tokens` or `ui.reference` unset: one question round (the screen files' globs, the tokens
   file, a live reference page or none), written by the main conversation through `trickster setup --answers <file>`
   (Spec values, "Setup's ui write path"). No picked product for the area: skill `references` (suggest, pick).
2. Critique (a redesign only): the ux-reviewer's critique mode inspects today's screen part by part: per part its
   job, what to keep, what is off (structure, colours, shapes, text, spacing, alignment) with the measured evidence,
   and the correction; plus one whole-screen line: does the screen answer its user's main question at a glance (its
   current state first, the goal visible), not only pixel differences. Parts come from this critique, or for a new
   screen from the spec's Flow; each part has a name and a place ("top bar", "left rail").
3. References: the main conversation slugs the part names and starts `trickster:researcher` for each picked product
   with them; it runs image research within its budget and lists real pictures' URLs per part in the reference file
   (`## Pictures`, at most 4 per part). The ux-reviewer's reference mode then makes the
   pictures: `trickster references picture` for the listed URLs (the image gate), and `trickster shot` of picked
   public pages, cropped per part with `--selector` or `--clip` (the page gate). 2-3 pictures per part, each
   labelled `<part> · <product> · <page>` with one line on what is better there. Never a picture drawn from memory;
   a refusal is reported, never retried another way. One part's pictures differ visibly (layout, density or
   colour); near-identical ones count as one; with fewer than 2 real options the report says `<part>: fewer than 2
   real options` instead of padding. It looks at every picture before it reports.
4. Reference pick: per part, the main conversation shows that part's pictures in the chat (rule `visual-templates`,
   "Showing screens"), then asks one question (the pick format below). The answers are the part's picks.
5. Draft: the ux-reviewer's draft mode runs `trickster mockup init <dir>` (the kit loads `ui.tokens`), then draws 2
   strong choices per screen from the picks, as HTML, with real data from the repository (invented data marked in the
   index), every state the spec lists (empty, loading, error, long text, many items, each width it names). Each
   choice has its "Wins on / Costs" line; a self-check drops a choice that would win for no user and draws it again.
   It shoots every page and state, looks at each picture, and fixes what is crowded before it reports.
6. Draft pick: per part, the same format: the part's crop from each choice in the chat, then the question. A mix
   typed as "Other" or the answer "redraw" is valid: those parts are drawn again knowing the earlier picks (one
   redraw round per part; after it the owner names a reference instead). The picks fill `## Compare list`.
7. Compose: one final per screen and width from the picks, shot and shown whole; the owner's OK, with fixes, before
   anything is saved. The ux-reviewer writes the spec's `## Target checklist` from the final's HTML.
8. Save: each final goes on the story, labelled (`trickster story picture <id> <png> --label "<screen> <width>:
   final"`); the spec's `Targets:` line names the labels with the SHA the owner confirmed (Spec values, "Targets by
   label"). Then the spec review, the tests and the build as today.
9. After the build: the reviewer (card-reviewer, then the ux-reviewer's picture check) shoots the built screen with
   `trickster shot --compare`, saves each compare on the story (it replaces the previous compare of that target, and only that: the story's Before, Agreed and After pictures stay, #892) and
   fills the target checklist from the compare pictures; the builder's own "same" never counts. After the owner's
   Look OK (`ui.lookStep`) comes one remarks round (question: merge as is / remarks) before the merge.

Pick format (steps 4 and 6): the question's header is the part's name; its text says what the part is (its job, where
it sits on the screen); one option per choice, labelled with the choice's letter and a short name, its description
where that choice sits in its picture and what it wins on; never a combination as an option; no "Recommended" label in
a pick round; the owner may type a mix or "redraw" as Other.

Who can do what: only the owner picks a product, picks per part, confirms a final and a target's SHA; the researcher
  names URLs and writes its one file; the ux-reviewer fetches, shoots, draws, composes and writes the checklist, never
  confirms; no agent widens the allow list (the picks come from the main checkout's config, the refusal names no
  command); agents never redraw a confirmed target to match the build.
Created / changed: story pictures with labels (finals, compares) in the main checkout's `<state>/pictures/`
  (gitignored, per clone); the spec's `Targets:` line, `## Compare list` and `## Target checklist`; the kit and the
  drafts in the drafter's own worktree or scratchpad (`story picture` copies the finals into the main checkout's
  state; tracked `docs/pictures/` folders stay as they are); reference pictures in gitignored
  `docs/references/<name>/` (third-party pictures never land in the repository; the reference file keeps each link
  and its line); `<state>/reference-fetches.json` (the fetch budget); config `ui.tokens`.
Ends / cleanup: only finals and compares go on the story, labelled; round drafts and crops end with the drafter's
  folder; a compare replaced by a newer one of the same label is deleted from `<state>/pictures/`; the browser and its
  temp profile end with each `trickster shot`; the compare page's temp folder and the mockup module's child end with
  their command; `trickster references drop` removes the reference's picture folder with its file.
Settings: `ui.tokens` (new, a path inside the repository: a `.css` file with a `:root` block, or a `.js`/`.cjs`
  module; no default); `references` (existing, the page gate's hosts); `ui.files`, `ui.reference`, `ui.lookStep`,
  `ui.uxReviewer` (existing). The budget numbers are fixed values, no key.
Notifications: the pick questions; the final OK; the remarks round; a notice when a clone lacks a story's target
  pictures (the check is skipped, not refused); a `doctor --setup` warning when `docs/references/*/` is not ignored
  in a project with `ui` or references.
Touches (each line replaced, in the build PR):
  - `skills/feature-build/SKILL.md:23` "A new screen is drawn once: the recommended version, never 2-3 options" →
    "A new screen or a whole-screen redesign: the screen path (rule `screen-targets`); a small change: one drawing".
  - `rules/feature-spec.md`, "Anything users see": the 2-3 options at `<spec>-option-N.png`, the rename and "Never
    generate mock-up code as an option" → the screen path's targets on the story by label, HTML drafts on the kit;
    the template's `Targets:` line shows both forms; "Screen comparison" (`<picture> missing`: BLOCKED) adds "a
    label not in this clone: the check is skipped with the notice; a changed SHA is still refused"; Workflow step 1
    "compare first" applies to a small change, the screen path's picks fill `## Compare list`; Checklist "Targets"
    names `## Target checklist`.
  - `agents/ux-reviewer.md`: description (line 3) and lines 13-15 as in Spec values; at most 40 lines.
  - `agents/researcher.md`: image research and `## Pictures` (Spec values); it still writes one file only.
  - `rules/visual-templates.md` "Draft: two good choices" step 2 "the recommended one first" → "no Recommended label
    until the owner has seen both"; step 3 adds "look at every picture before showing any".
  - `rules/screens.md` "Before a screen" names rule `screen-targets` for a new screen or a redesign.
  - `skills/orchestrate/notice.md:59` chain "compare first (a screen change)" → "the screen path (rule
    `screen-targets`) or compare first (a small screen change)"; `:71-74` the ux-reviewer's spec pass writes the
    picture list from the finals' states and sizes, the screens-checker's before pictures stay (a redesign's critique
    reads them); the screen line adds the remarks round after Look OK.
  - `agents/card-reviewer.md`: fills `## Target checklist` from `trickster shot --compare` pictures.
  - New `rules/screen-targets.md` (the path, the modes, the pick format), at most 150 lines.
  - Code: `scripts/lib/browser.js` split into `shot-capture.js` (CDP capture, Fetch gate, selector, clip, mobile,
    batch) and `shot-compare.js`; new `scripts/lib/shot-allow.js` (page gate), `scripts/lib/image-fetch.js` (image
    gate) behind `trickster references picture` (`scripts/references/cli.js`), `scripts/lib/mockup.js` behind
    `trickster mockup init`; `scripts/lib/ui-targets.js` (Targets by label); `scripts/lib/config.js` (`ui.tokens`, no
    format bump); `scripts/install/setup.js` (the `ui` write path and the
    `.gitignore` line); `scripts/checks/setup.js` (the ignore check); `scripts/story/cli.js` and new
    `scripts/story/picture-cli.js`, `print.js`; `scripts/story/cards.js` (`pictureOf`, the skip notice);
    `bin/trickster.js` (help lines, `mockup`); `scripts/lanes/shoot.js` unchanged.
  - This repository: `trickster.config.json` `version` 8, `ui { tokens, files }`, the `parity-owners` lane extension
    and the lanes' `command` and `files`; `.gitignore` `docs/references/*/`; `README.md` and `docs/specs/trickster.md`
    Status in the build PR.
Reuse: `devtoolsHeight` (`scripts/lib/browser.js:76`) already opens a CDP session with
  `Emulation.setDeviceMetricsOverride`: the capture moves there (`Page.captureScreenshot`), which fixes the 512 px
  floor and the short window at one root; `withBrowser` and the temp profile unchanged; `--compare` is an HTML page
  of the two pictures shot by the same capture (no image dependency); the image gate uses node's `https` and `dns`
  and the signatures and size cap of `scripts/story/pictures.js`; the story picture format already carries `label`
  and the panel shows it (`scripts/dashboard/panel.js:46`); `savePicture` and the store's lock for `--replace` and the
  budget; the `first-use` fact (`scripts/story/first-use.js`); config `references[].link` for the page gate;
  `isInside` plus real paths for `ui.tokens`; setup's `gitignore` helper; the dashboard's `rootCss()`
  (`scripts/dashboard/tokens.js`) as this repository's tokens; `readTargets`'s SHA rule for labels; rule
  `visual-templates` for showing pictures and the 2-choice rule. Comparable tools: Chromatic keys a snapshot by story
  and viewport and the reviewer's accept makes the baseline (here: the target label and width, the owner's confirm);
  Percy shows built and baseline side by side per width (here: `--compare`; its pixel overlay is not included);
  Figma branches keep explorations apart from the one main file (here: drafts in the drafter's folder, finals on the
  story); Mobbin and Page Flows collect real screenshots of products (here: image research of public pictures).
Not included: a pixel-diff overlay; any picture drawn from memory or redrawn by hand; shooting a page behind a login
  (only pictures the product made public); a picture viewer inside the question tool or a pick page; committing
  targets or reference pictures to git; sharing them between clones; a third draft choice; budget numbers as config
  keys; the dashboard's own job and agent rows' step source (logged on #404).
Open questions: none (01-12: the owner's answers, round 2 and the image-research decision; review round 1 folded).

## Spec values

In [screen-targets-values](screen-targets-values.md) (kept apart for size) and, for both gates,
[screen-targets-security](screen-targets-security.md).

## Test plan

In [screen-targets-values](screen-targets-values.md) and [screen-targets-security](screen-targets-security.md):
`test/screen-targets-shot.test.js`, `test/screen-targets-lib.test.js`, `test/reference-pictures.test.js`,
`test/screen-targets-install.test.js`, `test/screen-targets-docs.test.js`, `test/parity-owners.test.js`,
`test/journeys/story.test.js`, and the real run per part.

## Failure modes

- No Chrome or Edge: `trickster shot` refuses with today's `NO_BROWSER` line; references then come from images only.
- A page outside the picks, a remote `http://` page, a hop to another host or to a local target: refused before the
  request is sent, no picture (the page gate); the reference mode reports it, never retries another way.
- An image URL on a private address, a non-image body, a body over 10 MB, a spent budget: refused, nothing written
  (the image gate).
- A cookie banner on a public page: the reference mode crops past it with `--selector`, or uses an image instead.
- No real picture for a part: `<part>: fewer than 2 real options`; the owner names another product or page.
- `--selector` matching nothing, `--clip` outside the page: exit 1, no png (never a blank picture).
- `ui.tokens` unset, missing, outside the repository, a link out, a module that hangs or throws: `trickster mockup
  init` refuses naming the key and the file; no kit written.
- The owner's picks leave a part with no strong choice: one redraw round for that part, then the owner names a
  reference instead.
- A clone without the story's labelled pictures: the target check is skipped with the notice, never BLOCKED (owner
  29-11); a SHA that differs is still refused.
- Two compares of the same target at once: one picture kept under the store's lock, the other file deleted.

## Known limits

- Targets and reference pictures live in one clone (owner 29-11, 01-12): another clone, Codex's full clone and CI
  skip the target check, and fetch or shoot the references again from the reference file's links.
- Public pictures show what a product published, not every signed-in screen.
- A tokens change during a sitting needs `trickster mockup init` again (it rewrites `tokens.css` only).
- The question tool shows text only: pictures come in the chat right before each question; a terminal without
  images gets the files' paths (rule `visual-templates`).
- A deleted labelled picture skips the target check in that clone (owner 29-11).
- The security limits (DNS rebinding of a page host, shared parent hosts, sub-resources, prompt injection through
  fetched text, data carried out in an image URL's query, a budget an agent can charge to another story):
  [screen-targets-security](screen-targets-security.md), "Known limits".

## Parts (one green part at a time; rule: build in parts)

1a. Ready: the `docs/references/*/` ignore line and the `doctor --setup` warning; setup's `extras.ui` write path and
   `setup --detect`; `ui.tokens`, migration step 8 and this repository's config; `story picture --label`.
1b. The page gate: CDP capture (Fetch gate, mobile, height, settle), `--selector`, `--clip`, batch, `allowedUrl`.
1c. References and the reference pick: the image gate and `trickster references picture`; researcher
   `## Pictures`; `rules/screen-targets.md` with all its headings (steps 1-4 and the pick format filled); ux-reviewer
   critique and reference modes; feature-build line 23.
2. Draft, pick, save targets: `trickster mockup init`; draft and compose modes; Targets by label in `readTargets`
   with `pictureOf` and the skip notice; feature-spec, visual-templates and notice.md chain lines.
3. The build check: `shot --compare`, `story picture --replace`, compares on the story, `## Target checklist` filled
   by the reviewer, the "at a glance" line and the remarks round after Look OK.
4. Agent and check tools: `story show --json`, `story list --first-use`; this repository's parity lane extension.

## Status

Spec ready for the test-writer, part 1a first. Written 01-12 on `feature/a-343-screen-targets` from #343's log, its
4 steps, the first spec review's 5 findings, the owner's answers of 01-12 (round 1, round 2, image research), review
round 1 (spec review 3 must, 6 should, 4 low; security M1-M4, T1-T19) and review round 2 (spec review 1 must, 4
should, 3 low; security R1-R9), all folded. No code yet.
Part 1a built (ignore line, doctor warning, setup's `extras.ui` write path, `ui.tokens` (no format bump, #438), `story picture
--label`/`--replace`, the screens keep-list line). Two failing tests cannot pass as written: the label test's NUL entry
(argv cannot carry a NUL) and the doctor test's `references` fixture (lacks `areas` and `researched`, so its config is invalid).
