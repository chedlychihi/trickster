# preparation (read from modes.md)

Only when the user asks to prepare (Away, a night or a run); the rules: `modes.md`. The user sends the start phrase after it.
First planning (`trickster next planning`), then the question rounds of every planned story, then specs and critiques, then ONE answer session.
It covers as many stories as a usual night merges (`--ready` shows the number missing), plus one or two spares; when those are done,
building stops and the recap says so.

1. `trickster story orchestrate --ready`, shown as it is.
2. One message (never the question tool: it blocks) with every open question, each with a recommendation. Read them only for rows that
   need an answer: the spec's open questions, critique points with no answer, open proposals, the `needs` line. With them, what is
   not yet said: focus, how many stories, until when (else `modes.morning`), what if done early.
3. Start what is ready at once, and the spec and critic of the "spec first" rows. Only a story with an open question waits.
4. Take the recommended answers (screens and hard decisions too) only once the start phrase (step 5) was sent, for what is still
   open then; until then an open question waits. Never for unfinished rounds and never for loosening a safety check; said in the recap:
   - only the owner's yes missing: add the story's worktree, then `trickster story spec-ready <id> --unattended`;
   - a round cap: while the user is there, the message gives their command `trickster story answer <id>.<step> "<answer>"`;
     one still open after the start phrase: `--unattended`;
   - a `needs` line of a critic's round (the finished rounds are recorded) takes the recommended answer, is cleared (`story set <id>
     --needs none`) and is named in the recap; one from before the draft stays and the story waits;
   - what waits for the owner unattended (`modes.md` "While away") or has no recommendation: it stays open, its story waits, and
     the recap names it.
   After the answers, run `--ready` again and start only what it then calls ready: an answer lifts no other reason.
   A late answer applies to every story not yet built.
5. Give the start phrase, for the user to send: "away until HH:MM". A list already shown in this conversation is not shown or asked
   again. "back" drops the questions. Running work is never stopped.
