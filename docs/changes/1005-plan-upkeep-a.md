Stories and ideas are placed when filed: their parent's track, the owner's `--track <id|name>`, then the config map
(`tracks.<id>.paths` globs of named files and `.words` whole title words). Track order breaks ties and the output names
both matches. Agents cannot choose a track; unmatched agent filings use General. An unmatched owner filing prints the
active tracks and refuses; projects without active tracks keep their existing filing behavior.

Every story-store filing uses one placement rule under the story lock. The story and its placement commit in one
stories.json write; plan.json is a recoverable projection. A failed projection leaves the placement readable and is
retried by the next write. Placement re-reads the plan before committing; later manual track removals are respected.
Full tracks and unreadable plans refuse ordinary filings without saving the story.

The state-only format-18 migration places existing open trackless stories once, using parent, map and General. Already
placed and closed stories stay put; overflow at 60 stories per track or 9 active tracks stays unfiled. A saved migration
marker prevents later runs from moving overflow after room opens. This repository's config remains at format 17.
Doctor names each map entry for a missing or retired track once. The plan remains computed from tracks.
