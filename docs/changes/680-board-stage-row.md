Dashboard (#680): the Board has one stage row. Its columns are named Todo, Building and Look, and Tests is a column of
its own. The row of stage counts above it, the "By main story" view and the header's red lane count are gone; the
columns no longer scroll on their own, the page scrolls. A click on a card's number copies `#n (title)`; the story
does not open.

Labels (id, status, kind, route, agent, PR and count chips, "need you") have 4 px corners, not pills. Story cards
have their coloured left edge again: the stage's colour, in Todo the kind's; orange when the story needs you, amber
when it stalled. The card's bottom is two tidy lines: the agent and PR or check chips (left out when there are none),
then the kind and route as icons (their word on hover) with the time. Taste line of 08-12 in `docs/rules/taste.md`:
"labels have 4 px corners, not pills; story cards keep a coloured left edge; card footer: kind and risk as icons on the
time line (owner 08-12)", over the mock.
