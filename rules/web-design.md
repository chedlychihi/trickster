# Web design: the rules for every web page a project builds

One way to design a web page, the same for all of them. A project's own look (its theme, tokens, surfaces) is an
override of this rule (`trickster doctor` lists it); these defaults hold until then. Read `docs/rules/taste.md` when it
exists: the owner's picks win over a line here.

When a design skill such as `ui-ux-pro-max` is installed, use it on top of these rules; these rules win on a conflict.

## Direction

Said in the brief, checked in every review.

- A page is for one reader doing one job: name the reader, the job and two or three references of comparable tools
  (rule `ux-references`) before drawing.
- A tool for people who work in it is calm and dense; a page that sells something is bolder, with the product's real
  screens as its pictures, never illustrations.

## What a page says

- **Plain words first**: what it means for the reader, in their words ("70 merged PRs aren't live yet"); commands,
  paths and ids come after, as code chips, or folded.
- **The most important thing biggest**: the one thing that needs the reader goes in the page's hero; the rest in
  cards below, in order of what they ask.
- **Numbers that need no action stay small**: a calm number is a small pill or a word ("Nothing failing"), never a big
  tile. A number in colour means "look at this".
- **Each section starts with a visual**: an icon pipeline, a progress bar, a ring, a status circle, tags. Never a
  bullet list or label / value rows as the first thing.
- What is more opens on click (a folded section, a row's details); a page does not show everything at once.

## The system

Decided once, reused: the project's stylesheet is the source and its icon set the icons (line icons, 24 px, stroke 2).
A new value goes into this table first, never inline.

| Piece | Value |
| --- | --- |
| Spacing | a 4 px grid: 4 · 8 · 12 · 16 · 24 · 32 · 48 |
| Type | 12 · 13.5 · 15 · 18 · 26 · 34; weights 400 · 600 · 800, or the font's nearest; tabular numbers for counts |
| Font | the project's `## Type`; none yet: the computer's own sans, code in a monospace |
| Radius | 6 (tags) · 10 (buttons, rows) · 16 (cards, hero) |
| Depth | borders, not shadows; a shadow only under a floating thing (a menu, a dialog) |
| Colour | one accent; green good, red failed, amber running or warning, grey calm; colour never alone (an icon or a word with it); a light theme when the project has one; new colours: rule `colour-system` |
| Button | height 38, padding 9 × 16, radius 10; small: padding 6 × 12, radius 8; the main one filled |
| Card | padding 24, border 1, radius 16; a title (18), a count or a link on the right |
| Pill | a status word on a soft colour, radius 999, a dot or a line icon before it |
| Row | padding 14 × 24, a line between rows, its action on the right |
| Tag | 12.5, weight 600, radius 6, padding 1 × 8 |

The shared pieces: the side navigation (pages in groups with their live count); the head (date, big title, status
pills, Updated + Refresh); the hero (an eyebrow, a headline, one sentence, one or two buttons, an icon pipeline: done
steps green, the reader's step in the accent, the rest grey, dashed links for what waits); cards with rows; segmented
filters; tags; folded sections. A page's own styles live in its own file.

## Banned

The AI tells: gradient text; a row of identical icon cards (vary the layout, or a list); an eyebrow on more than the
hero; emoji used as icons (line icons only); glass or blur; soft shadows on every card; everything centred;
purple-pink gradients as decoration; timid default palettes or the browser's default font; filler words ("Lorem",
"Seamless", "Powerful", "Unlock"). The clean-up pass runs this list over the diff before anyone looks.

## States

The definition of done. Every page, and every list on it, shows **empty**, **loading**, **error**, **very long
text**, **many items** and **0 / 1 / many** (the words follow the count). Each is screenshotted with real data and
compared with its brief and section sheets before anyone sees it.

**Accessibility**: contrast WCAG AA; a visible focus ring; every action by keyboard; colour never alone; targets at
least 32 px. **Motion**: the project's set (rule `motion-system`). No set yet: what already moves stays, a new part that must move takes the quiet times; none with `prefers-reduced-motion`.

## Screenshots

`trickster shot <url> <out.png> --width 1440` and again at `--width 390` (headless, temp profile, stopped by pid), in
light and dark when the project has both. A page's pictures are its review, not its code; a branch's page files are
shown by its own preview on a free port, never a second copy of a running tool. No browser: say "screens not checked".

## A redesign

1. A short brief (direction and references, above), then three rough looks in the chat, the pick, then its sections (`ux-draw.md`).
2. The owner's OK.
3. Build it page by page; each page screenshotted (desktop first, then phone), compared with its section sheets and layout note, fixed where
   it differs.
4. Two review passes before the owner looks: a **design review** (the focal point: what the eye lands on first;
   hierarchy, type, colour, surfaces, states, motion), then the **clean-up pass** (the banned list over the diff:
   generic tokens, default fonts, identical cards, missing states, harsh borders). Findings carry the screenshot and
   the exact selector.
5. Refine one thing per round (type, colour, motion, background or the reference), never all at once.
6. Real data only: what the mockup shows that the data does not have is left out or replaced by what exists, and said.
