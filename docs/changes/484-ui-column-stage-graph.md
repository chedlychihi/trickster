Dashboard (#406 part 9): the Board's stage row is one `column` component and the story panel's stepper and the bars of
parts are one `stageGraph` component (`scripts/dashboard/ui/column.js`, `stage-graph.js`). The Flat board now has a
column for every stage, as in the agreed mock: the Inbox first, with its stale count on its head, and Done last; an empty
stage and Done are a slim box with the name and count. The stepper has nine steps (Todo is one) with the time each was
reached under it (the date and how long it took are on hover). In flight no longer draws a node graph per running check.
