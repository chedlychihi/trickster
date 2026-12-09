Tracks and Needs-you notes (#698, part 1b): `trickster story track add|set|order|move|remove|retire|list` groups stories into
up to 9 named, ordered tracks, and `story status` prints one table per track (8 rows, then `Later:`; a seventh track is one line);
stories in a track leave `In flight`. `story status need add|done` keeps up to 12 notes under Needs you. Both live in
`<state>/plan.json` (a new file; missing means empty; an unreadable or newer one is never written over). A subagent's
writes are refused by the fact guard.
