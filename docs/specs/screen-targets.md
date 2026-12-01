<!-- template: spec -->
# Feature spec: screen targets in one sitting (#343)

Feature: a supported path from references to owner-picked target pictures in one sitting: reference pictures per
  part, a per-part pick, two strong drafts on the project's own tokens, a per-part pick of the drafts, the final
  targets saved on the story, then the build checked against them.
Goal: story #342's targets (29-11) took one sitting but every step needed a workaround (a crop script, a hand-copied
  stylesheet, a shot loop, pictures with no names, picks asked without the picture in view, a builder's wrong "same").
  The screen path of skill `feature-build` turns that sitting into tools and agent text, for any project with a `ui`.
Who: the owner (picks per part, the final OK, the remarks round); the main conversation (runs the path, shows the
  pictures, asks); `trickster:ux-reviewer` (critique, reference, draft and compose modes); `trickster:researcher`
  (fetches a reference's pictures with WebFetch when a live shot is not possible); `trickster:card-reviewer`
  (the target checklist); every project with a `ui` config.
Part of: story #343 (4 steps and every gap of its log), before the first project's switch.
Owner decisions: #343 log 29-11 (drafter, reference shots, pick-now, targets on the story, out of git; the spec
  review's 5 findings taken; parts order), steps 1-4, and the answers of 01-12 (binding):
  1. Reference pictures are `trickster shot`s of public pages of picked products (https only, every other site
     refused); a page behind a login is redrawn in HTML, labelled `redrawn from <product>, <page>`.
  2. Before any draft, per part of the screen: 2-3 reference pictures, one line each on what is better there; the
     owner picks per part; then the drafter draws 2 strong choices (never 3) from those picks.
  3. Pick rounds: the part's pictures go into the chat right before each per-part question (no pick page); each
     question says what the part is and where each choice sits in its picture; one choice per option, never a mix.
  4. Drafts load the project's tokens file, named by the new key `ui.tokens`: nothing copied by hand; its migration
     step and this repository's config in the same PR.
  5. All of #343 before the first project's switch, built in ordered parts, the path to saved targets first.
  Learned in the #404 mock run (01-12): the drafter looks at every shot before it reports, and draws every state the
  spec lists (none is optional). Its 3 reference redraws per panel came out near-identical: the ux-reviewer has no
  web access and redrew from memory in our tokens with our data (#343 log 01-12). So a reference is a live shot or a
  picture the researcher fetched, in the product's own look; a redraw (login pages only) keeps the product's layout,
  density and colours, never our tokens; one part's references differ visibly, or fewer than 2 real options is said.
Values and tests: [screen-targets-values](screen-targets-values.md) (Spec values, Test plan).

## Flow (skill `feature-build`, the screen path)

Scope: a new screen or a whole-screen redesign takes steps 1-8. A small screen change (a text, a count, a fix that
keeps the layout) keeps today's path: one drawing, the owner says what is off (rule `visual-templates`).

1. Ready: the main conversation checks `ui` and the story's area picks (`trickster references list --story <id>`).
   `ui` or `ui.tokens` unset: one question (the screen files' globs, the tokens file), written through
   `trickster setup --answers <file>` by the main conversation. No picked product with a public page for the area:
   skill `references` (suggest, pick) before step 3.
2. Critique (a redesign only): the ux-reviewer's critique mode inspects today's screen part by part: per part its
   job, what to keep, what is off (structure, colours, shapes, text, spacing, alignment) with the measured evidence,
   and the correction; plus one whole-screen line: does the screen answer its user's main question at a glance (its
   current state first, the goal visible), not only pixel differences. Parts come from this critique, or for a new
   screen from the spec's Flow; each part has a name and a place ("top bar", "left rail").
3. References: the ux-reviewer's reference mode shoots public pages of the picked products (`trickster shot`, crop per
   part with `--selector` or `--clip`), 2-3 pictures per part, each labelled `<part> · <product> · <page>` with one
   line on what is better there. A reference is the product's real look: a live `trickster shot`, or a picture
   `trickster:researcher` fetched (WebFetch: the ux-reviewer has no web access, so it never draws a reference from
   memory). Only a page behind a login is redrawn in HTML, keeping the product's own layout, density and colours,
   never the project's tokens or data, labelled `redrawn from <product>, <page>`. One part's references differ
   visibly (layout, density or colour); near-identical ones count as one, and with fewer than 2 real options the
   report says so (`<part>: fewer than 2 real options`) instead of padding. It looks at every picture before it reports.
4. Reference pick: per part, the main conversation shows that part's pictures in the chat (rule `visual-templates`,
   "Showing screens"), then asks one question (the pick format below). The answers are the part's picks.
5. Draft: the ux-reviewer's draft mode runs `trickster mockup init <dir>` (the kit loads `ui.tokens`), then draws 2
   strong choices per screen from the picks, as HTML, with real data from the repository (invented data marked in the
   index), every state the spec lists (empty, loading, error, long text, many items, each width it names). Each
   choice has its "Wins on / Costs" line; a self-check drops a choice that would win for no user and redraws it. It
   shoots every page and state, looks at each picture, and fixes what is crowded before it reports.
6. Draft pick: per part, the same format: the part's crop from each choice in the chat, then the question. A mix
   typed as "Other" or the answer "redraw" is valid: those parts are redrawn knowing the earlier picks (step 5 again,
   once per round).
7. Compose: one final per screen and width from the picks, shot and shown whole; the owner's OK, with fixes, before
   anything is saved. The ux-reviewer writes the spec's `## Target checklist` from the final's HTML.
8. Save: each final goes on the story, labelled (`trickster story picture <id> <png> --label "<screen> <width>:
   final"`); the spec's `Targets:` line names the labels with the SHA the owner confirmed (Spec values, "Targets by
   label"). Then the spec review, the tests and the build as today.
9. After the build: the reviewer (card-reviewer, then the ux-reviewer's picture check) shoots the built screen with
   `trickster shot --compare`, saves each compare on the story (it replaces the previous compare of that target) and
   fills the target checklist from the compare pictures; the builder's own "same" never counts. After the owner's
   Look OK (`ui.lookStep`) comes one remarks round (question: merge as is / remarks) before the merge.

Pick format (steps 4 and 6): the question's header is the part's name; its text says what the part is (its job, where
it sits on the screen); one option per choice, labelled with the choice's letter and a short name, its description
where that choice sits in its picture and what it wins on; never a combination as an option; no "Recommended" label in
a pick round; the owner may type a mix or "redraw" as Other.

Who can do what: only the owner picks, confirms a final, and confirms a target's SHA; the ux-reviewer shoots, draws,
  composes and writes the checklist, never confirms; agents never redraw a confirmed target to match the build and
  never shoot a site outside the picked products; `trickster shot` refuses every other remote host.
Created / changed: story pictures with labels (finals, compares) in the main checkout's `<state>/pictures/` (gitignored,
  per clone); the spec's `Targets:` line and `## Target checklist`; the kit files (`tokens.css`, `shell.html`) and the
  drafts in the drafter's own folder; reference pictures (open question 2 for their home); config `ui.tokens`.
Ends / cleanup: drafts and reference crops end with the drafter's folder (open question 4); a compare replaced by a
  newer one of the same label is deleted from `<state>/pictures/`; the browser and its temp profile end with each
  `trickster shot` (today's rule); the compare page's temp folder is removed after its shot.
Settings: `ui.tokens` (new, a path inside the repository: a `.css` file with a `:root` block, or a `.js`/`.cjs`
  module; no default); `references` (existing, the allow list's hosts); `ui.files`, `ui.lookStep`, `ui.uxReviewer`
  (existing).
Notifications: the pick questions; the final OK; the remarks round; a notice when a clone lacks a story's target
  pictures (the check is skipped, not refused).
Touches (each line replaced, in the build PR):
  - `skills/feature-build/SKILL.md:23` "A new screen is drawn once: the recommended version, never 2-3 options" →
    "A new screen or a whole-screen redesign: the screen path (rule `screen-targets`); a small change: one drawing".
  - `rules/feature-spec.md`, "Anything users see": the 2-3 options at `<spec>-option-N.png`, the rename and "Never
    generate mock-up code as an option" → the screen path's targets on the story by label, HTML drafts on the kit;
    the template's `Targets:` line shows both forms; Checklist "Targets" names `## Target checklist`.
  - `agents/ux-reviewer.md:13-15` (2-3 options, `-option-N.png`, rename) → four modes, one line each, pointing to
    rule `screen-targets` (critique, reference, draft, compose); the picture check line adds the compare and the
    checklist; at most 40 lines.
  - `rules/visual-templates.md` "Draft: two good choices" step 2 "the recommended one first" → "no Recommended label
    until the owner has seen both"; step 3 adds "look at every picture before showing any".
  - `rules/screens.md` "Before a screen" names rule `screen-targets` for a new screen or a redesign.
  - `skills/orchestrate/notice.md` screen line: the remarks round after Look OK, before the merge.
  - `agents/card-reviewer.md`: fills `## Target checklist` from `trickster shot --compare` pictures.
  - New `rules/screen-targets.md` (the path, the modes, the pick format), at most 150 lines.
  - Code: `scripts/lib/browser.js` split into `shot-capture.js` (CDP capture, selector, clip, mobile, batch) and
    `shot-compare.js` (the side-by-side page); `scripts/lib/shot-allow.js` (the host rule); new
    `scripts/lib/mockup.js` behind `trickster mockup init`; `scripts/lib/ui-targets.js` (Targets by label);
    `scripts/lib/config.js` (`ui.tokens`, `FORMAT` 8); `scripts/lib/migrations.js` (step `to: 8`);
    `scripts/story/cli.js` and `print.js` (`--label`, `--replace`, `show --json`, `list --first-use`);
    `scripts/story/cards.js` (the skip notice); `bin/trickster.js` (help lines, `mockup`); `scripts/lanes/shoot.js`
    unchanged (same `takeShot` call, same picture).
  - This repository: `trickster.config.json` `version` 8, a `ui` block (open question 1), the lanes' `command` and
    `files` for the new tests (Spec values, "Lanes"); `README.md` and `docs/specs/trickster.md` Status in the build PR.
Reuse: `devtoolsHeight` (`scripts/lib/browser.js:76`) already opens a CDP session with
  `Emulation.setDeviceMetricsOverride`: the capture moves there (`Page.captureScreenshot`), which fixes the 512 px
  floor and the short window at one root; `withBrowser` and the temp profile unchanged; `--compare` is an HTML page
  of the two pictures shot by the same capture (no image dependency); the story picture format already carries
  `label` and the panel shows it (`scripts/dashboard/panel.js:46`); `savePicture` and the store's lock for
  `--replace`; the `first-use` fact (`scripts/story/first-use.js`) for the list; config `references[].link` for the
  allow list; `isInside` for `ui.tokens`; the dashboard's `rootCss()` (`scripts/dashboard/tokens.js`) as this
  repository's tokens; `readTargets`'s SHA rule for labels; rule `visual-templates` for showing pictures and the
  2-choice rule. Comparable tools: Chromatic keys a snapshot by story and viewport and the reviewer's accept makes the
  baseline (here: the target label and width, the owner's confirm); Percy shows built and baseline side by side per
  width (here: `--compare`; its pixel overlay is not included); Figma branches keep explorations apart from the one
  main file (here: drafts in the drafter's folder, finals on the story).
Not included: a pixel-diff overlay; shooting a page behind a login (redrawn instead); a picture viewer inside the
  question tool or a pick page; committing targets to git (owner 29-11: on the story); sharing targets between
  clones; a third draft choice; the dashboard's own job and agent rows' step source (logged on #404).
Open questions: at the end of this file (for the owner's next Q&A round).

## Spec values

In [screen-targets-values](screen-targets-values.md) (kept apart for size): the shot flags, the allow
list, `--compare`, `story picture --label/--replace`, `story show --json`, `story list --first-use`, `ui.tokens` and
its migration step, `mockup init`, Targets by label, `## Target checklist`, the remarks round, the new rule's
headings, the ux-reviewer's modes and the lanes.

## Test plan

In [screen-targets-values](screen-targets-values.md): the shot journey, rules, story CLI and docs tests in
`test/screen-targets-shot.test.js`, `test/screen-targets-rules.test.js`, `test/screen-targets-docs.test.js` and
`test/journeys/story.test.js`, and the real run per part.

## Failure modes

- No Chrome or Edge: `trickster shot` refuses with today's `NO_BROWSER` line; the path stops at step 3 with that line.
- A reference host not picked, a remote `http://` page, or a redirect off the picked host: refused, no picture
  (Spec values, "Allow list"); the reference mode reports the refusal, never retries another way.
- A cookie banner or a sign-in wall on a public page: the picture shows it; the reference mode crops past it with
  `--selector`, or redraws the page (labelled, in the product's look) and says so.
- No live shot and no fetched picture for a part (and no login page to redraw): that part has fewer than 2 real
  options and the report says so; the owner names another product or page, never a redraw from memory.
- `--selector` matching nothing, `--clip` outside the page: exit 1, no png (never a blank picture).
- `ui.tokens` unset, missing, outside the repository, or a module with neither `rootCss()` nor a token object:
  `trickster mockup init` refuses naming the key and the file; no kit written.
- The owner's picks leave a part with no strong choice: that part is redrawn (step 6), at most one redraw round per
  part before the owner is asked to name a reference instead.
- A clone without the story's labelled pictures (another clone, a fresh clone, a lost state folder): the target check
  is skipped with the notice of Spec values, never BLOCKED (owner 29-11); a SHA that differs is still refused.
- Two compares of the same target at once: one picture kept under the store's lock, the other file deleted.

## Known limits

- Targets live in one clone (owner 29-11): another clone, Codex's full clone and CI skip the target check.
- Reference pictures of a public page show what a visitor sees, not the product's signed-in screens.
- A tokens change during a sitting needs `trickster mockup init` again (it rewrites `tokens.css` only).
- The question tool shows text only: pictures come in the chat right before each question; a terminal without
  images gets the files' paths (rule `visual-templates`).
- The allow list matches hosts, not paths: any page of a picked product's host (and its subdomains) is allowed.

## Parts (one green part at a time; rule: build in parts)

1. References and the reference pick: CDP capture (mobile, height, settle), `--selector`, `--clip`, batch, the allow
   list; `story picture --label`; `rules/screen-targets.md` steps 1-4 and the pick format; ux-reviewer critique and
   reference modes (step 1 of the story, and step 4); feature-build line 23.
2. Draft, pick, save targets: `ui.tokens`, migration step 8, this repository's config; `trickster mockup init`; draft
   and compose modes (2 choices, every state, every shot looked at; step 2 of the story); Targets by label in
   `readTargets` and the skip notice; feature-spec and visual-templates lines.
3. The build check: `shot --compare`, `story picture --replace`, compares on the story, `## Target checklist` filled
   by the reviewer, the "at a glance" line and the remarks round after Look OK (step 3 of the story).
4. Agent and check tools: `story show --json`, `story list --first-use`, the parity-row check (open question 3).

## Status

Spec written 01-12 on `feature/a-343-screen-targets` from #343's log, its 4 steps, the spec review's 5 findings
(folded) and the owner's answers of 01-12. Next: the owner's Q&A on the open questions below, then the test-writer
for part 1. No code yet.

## Open questions

1. This repository's `ui` block: (a) `tokens` and `files` (`scripts/dashboard/**`): dashboard changes become screen
   changes and need targets; (b) `tokens` only with `files: []`: nothing counts as a screen change while the
   dashboard is parked.
2. Reference pictures' home: (a) `docs/references/<name>/<part>.png`, committed beside the reference file; (b) the
   same folder, gitignored (third-party pictures stay out of a public repository).
3. The parity-row check (a `docs/parity.md` row still missing whose story is Done) must stay neutral: (a) a doctor
   check over checklist files named by a config key (with its migration step); (b) this repository's own extension,
   no core change.
4. Drafts and reference crops after the picks: (a) kept in the drafter's folder and gone with it, only finals and
   compares go on the story; (b) every round's pictures on the story, labelled, so the panel keeps the history.
5. Where the drafter writes when the main checkout is refused (story step 3a): (a) its own worktree or scratchpad,
   and `story picture` moves the finals into the main checkout's state; (b) the main checkout's
   `docs/pictures/<id>/`, gitignored, through a new move command.
