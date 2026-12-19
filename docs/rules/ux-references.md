# UX references: patterns from similar tools, by screen kind

What good tools already do, one line per pattern, researched once per kind with skill `references` and read by the
`trickster:ux-reviewer` and the spec Q&A. The owner's taste (`docs/rules/taste.md`) wins over a pattern. A project adds its own
kinds (a profile card, a post) in an override of this rule (`trickster doctor` lists it).

## This dashboard: how a screen is drawn (owner 19-12)

A dashboard draft never starts from a blank page. In order:

1. Read `docs/rules/dashboard-look.md` (pages, panel style, components and patterns) and `docs/rules/taste.md`.
2. Look at today's screen (before pictures). What it shows stays unless the spec or the owner drops it.
3. Copy the `.html` of the nearest confirmed drawing in `docs/specs/pictures/` (`dash-35.html` for panels, or a later
   confirmed one for the same page) and change it. Build only from the listed components and patterns.
4. A chip, badge or bar shows only data that exists today, or the spec says which new data it needs.
5. A new element is added to the component list in the same PR.
6. Compare the drawing side by side with `dash-35.png` and today's screen before showing it to the owner.

## Line

`- pattern · tool · link · YYYY-MM-DD · where it is used`; a pick against it ends the line with `not used: <why>`.
An entry older than 6 months is researched again when its kind is next needed.

## Settings panel

- each setting is a row with its name and one small line on the left and its control on the right · Linear · https://linear.app/docs/workspaces · 2026-11-13 · name in bold, small line, button beside
- settings grouped in titled sections that the side navigation jumps to (General, Build, Domains, Security) · Vercel · https://vercel.com/docs/project-configuration/project-settings · 2026-11-13 · tabs are the sections
- destructive actions last, in their own red area with a confirm step (Danger Zone) · GitHub · https://docs.github.com/en/repositories/creating-and-managing-repositories/deleting-a-repository · 2026-11-13 · the last block of a panel
- a setting that depends on another shows the missing step as its action (Set up) instead of a dead switch · Vercel · https://vercel.com/docs/project-configuration/project-settings · 2026-11-13 · a setting that needs a key
- the page says it is saved and what changed, with a way back · GitHub · https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features · 2026-11-13 · a last-change line with Undo

## List

- subtasks nested in the list with a tree indent and a rolled-up count chip; a parent opens to its children inline · Height · https://height.app/ · 2026-11-18 · a list of work with sub-items
- a card's badges: checklist 3/5, picture count; a cover image only where it matters · Trello · https://support.atlassian.com/trello/docs/adding-cover-images-to-cards/ · 2026-11-17 · board cards

## Dashboard page

- collapsed empty columns, go-to keys (g + letter), the selected item's actions first in the command menu · Linear · https://linear.app/docs/board-layout · 2026-11-17 · board, palette
- one segmented step bar per build, pulsing while running, failed first, Rebuild / Cancel on the row · Buildkite · https://buildkite.com/docs/pipelines · 2026-11-17 · checks page
- the newest deployment as the hero, older ones compact with a thumbnail, a branch tag and relative time · Vercel · https://vercel.com/docs/deployments · 2026-11-17 · check history
- a job graph with each step's time; a queued run says it waits for a runner · GitHub Actions · https://docs.github.com/en/actions · 2026-11-17 · a running check
- quick create: title + details, property chips, Ctrl Enter, Create more, pasted images inline · Linear · https://linear.app/docs/creating-issues · 2026-11-17 · the idea box
- results grouped (Stories, Pages, Actions) with key hints and recents before typing · Linear · https://linear.app/docs/command-menu · 2026-11-17 · the palette
- a parent's card shows a progress ring and "2/5"; sub-issues list in the panel with status icons; the board can show or hide sub-issues · Linear · https://linear.app/docs/parent-and-sub-issues · 2026-11-18 · board: main story and sub-stories
- a PR chip on the card with the state in its dot (draft grey, open amber, checks green or red, merged violet) · Linear / GitHub Projects · https://linear.app/docs/github-integration · 2026-11-18 · a card's PR chip

## Status overview

- 3-state health (on track / at risk / off track) from the latest update; click opens it · Linear · https://linear.app/docs/initiatives · 2026-12-10 · a health dot per track that opens its report
- grey "no current update" and dashed stale state when an update is overdue · Linear · https://linear.app/docs/initiative-and-project-updates · 2026-12-10 · report age on the track row
- roll-up: one coloured chip per child's latest update · Linear · https://linear.app/docs/initiatives · 2026-12-10 · story chips per track
- completed items per week as a small curve per project · Linear · https://linear.app/docs/initiatives · 2026-12-10 · plan progress sparkline
- automatic "since last update" summary (delays, date or owner changes) · Linear · https://linear.app/docs/initiative-and-project-updates · 2026-12-10 · auto lines above a report
- latest update on the overview, history in an Updates tab, copy link or Markdown · Linear · https://linear.app/docs/initiative-and-project-updates · 2026-12-10 · reader shows newest first, list below
- status update = On track/At risk + dates + Markdown note, latest in the header, older stacked below · GitHub Projects · https://docs.github.com/en/issues/planning-and-tracking-with-projects/sharing-project-updates · 2026-12-10 · per-track state line
- high-density table and saved views (table, board, roadmap) · GitHub Projects · https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project · 2026-12-10 · switchable band layouts
- group by a field with sums in the group header · GitHub Projects · https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project · 2026-12-10 · tracks as groups with done/total
- roadmap with start and target dates, milestone markers, zoom · GitHub Projects · https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/customizing-the-roadmap-layout · 2026-12-10 · plan progress and next items
