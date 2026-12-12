<!-- template: spec v4 -->
# A dashboard that is easy to change: one clean base of parts (story #911)

Scope only: the owner's answers of 12-12. The draft, its critic and the second round follow after #892 (UX rounds).

The owner's answers are the Spec values below; their exact wording is still a draft.

## To settle in the draft

- How the finished files are proven to match their source (a check that builds and compares).
- Where the project theme (`dashboard.theme`) and the shared look of #404 and #406 live in the new base.
- A check for a style value nobody defines (`--r-8` is used in 3 places and defined nowhere).
- Takes in: #804 (first page too big), #840 (age of the state), #842 (one route table), #843 (reads that block the server).
- The order: server data, trial, the owner's pick, the Board, then the other pages (#405).

## Use cases

- The owner wants a changed label, colour or dot to appear everywhere when one shared part is edited → Spec value 5
- The owner wants the Board within a moment when the state changed → Spec value 3
- The owner wants to compare Preact and Svelte on the same Board when the trial is built → Spec value 1
- A project's user wants the dashboard without installing anything extra when trickster is installed → Spec value 2

## User journeys

First and daily:
- 1. the Board opens 2. a story moves 3. only that card changes → test: new-board
Failure and recovery:
- 1. the server stops and comes back 2. the page catches up by itself → test: new-board
Another person or machine:
- 1. a teammate updates trickster 2. the new page opens with nothing to build → test: new-board
Leaving and off:
- 1. a page has not moved yet 2. it opens in its old form from the same menu → test: new-board

## Spec values

1. A trial: the Board is built in both Preact and Svelte, same screen and same data. Compared on load time, smoothness, size and files per visual change; then the owner picks.
2. Build rule: a build and outside packages are allowed for developing trickster only. The finished files are saved in the repository; a project that installs trickster needs nothing extra. The "no dependency, no build" line in `CLAUDE.md` changes with this story.
3. Server first: before the trial the server delivers the board's state as small data and then only the changes. Measured 12-12: the board is 458 KB, a kept page answers in 2 ms, a rebuilt one takes 2 to 6.5 s.
4. Moving over: page by page, the Board first, each page its own PR; old and new pages work side by side until the last one is moved.
5. Look in the trial: `docs/specs/pictures/dashboard-base-sample.png`, with each running check collapsible (log and Stop inside, one arrow per check) and the goal banner in today's blue.

## Touches

Not drafted yet.

## Alternatives and non-goals

Not drafted yet.

## Design probe

Uncovered: to draft
General form: a page is made of shared parts fed by one state
Wins: a UX change in one place; no wait on a rebuilt page
Cost: a build while developing, finished files in the repository
Changeability: to draft

## Rollout

Not drafted yet.

## Contract

Not drafted yet.

## Test plan

Journey new-board (file named in the draft):
  1. The journeys above, written out with the draft → to settle

## Status
scope agreed 12-12. Next: the draft.
