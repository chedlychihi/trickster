# UX references: patterns from similar tools, by screen kind

What good tools already do, one line per pattern, researched once per kind with skill `references` and read by the
`trickster:ux-reviewer` and the spec Q&A. The owner's taste (`docs/rules/taste.md`) wins over a pattern. A project adds its own
kinds (a profile card, a post) in an override of this rule (`trickster doctor` lists it).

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
