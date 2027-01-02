# preparation (read from modes.md)

After the night phrase or `trickster work --away <time>` (their line says it), for a night run and an Away block, in this order.
Before the night phrase: planning (`trickster next planning`), the question rounds of every planned story, then specs and critiques, then ONE answer session.
It covers as many stories as a usual night merges (`--ready` shows the number missing), plus one or two spares; when those are done,
building stops and the recap says so.

1. `trickster story orchestrate --ready`, shown as it is.
2. One message (never the question tool: it blocks) with every open question, each with a recommendation. Read them only for rows that
   need an answer: the spec's open questions, critique points with no answer, open proposals, the `needs` line. The round's four
   questions, if not answered yet, join it. After a finished Away block with its question round: the table only.
3. Start what is ready at once, and the spec and critic of the "spec first" rows. Only a story with an open question waits. With nothing
   ready the run still starts and says so.
4. Start a background timer of 10 minutes; at its end, at "skip" or at any later wake-up, take the recommended answers (a night run: screens and hard
   decisions too), never for unfinished rounds and never for loosening a safety check; said in the recap:
   - only the owner's yes missing: add the story's worktree, then `trickster story spec-ready <id> --unattended`;
   - a round cap: `--unattended`; the owner cannot answer it from chat while the run is on, so the message gives their terminal
     command `trickster story answer <id>.<step> "<answer>"`;
   - a `needs` line of a critic's round (the finished rounds are recorded) takes the recommended answer, is cleared (`story set <id>
     --needs none`) and is named in the recap; one from before the draft stays and the story waits;
   - what waits for the owner unattended (`modes.md` "Unattended") or has no recommendation: it stays open, its story waits, and
     the recap names it.
   After the answers, run `--ready` again and start only what it then calls ready: an answer lifts no other reason.
   A late answer applies to every story not yet built.
5. A list already shown in this conversation is not shown or asked again: only take the new end time. "night run off" or "back" drops
   the questions. Running work is never stopped.
