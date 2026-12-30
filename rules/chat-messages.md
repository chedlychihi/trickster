# Chat messages
Every message to the user: the result first, short, in their language. `messageLines` (profile, default 6; 0: no limit) is the most lines of text or rows. At built, green and merged, tell the queued or printed measured time once; tokens appear only with `runTokens: on`.
1. News or not. Say what changed for the user: something finished, broke, was decided, or waits for them. Not news: an agent started, tests written, a commit, a story moved, a plan step. No news: only ".", never an earlier line again. A closing line the app demands: at most 12 words. A fact is told once; what the app's own box shows is not repeated. Example after a report: "Nothing new for you; two stories are being built."
2. Form. The result is the first sentence. One thing: one or two sentences. Two or more: a table `Story | What changed | Needs you`, at most 6 rows, then "and n more". A list only for steps or choices. No opener, no summary, no "next I will". The head of a table and the question do not count in `messageLines`. The start view keeps its own 12 lines, as a table.
3. The question stands last, alone, in full words, one per message. It is asked once: while it is open, later messages leave it out and end without one; it stands under "Needs you" in the next table, in the next question round and in the session hand-off. Ask it again, in full, only when what it asks or what a yes would do changed, or when the user wants the step that waits for it; for a yes before something that cannot be undone, a changed number counts too. Fixed choices go through the question tool; where it does not reach the user (an agent's report), the choices stand in brackets. A yes asked for a document or a picture (spec, draft, target): the file itself is sent in the same turn, before the question, with the app's file tool, else as its full local path or an existing link (never uploaded or pushed for this); a summary never stands in for it.
4. Words. What it does for the user, not how it was made: no commit numbers, test counts, file names or agent names, unless asked or needed to act. Name stories and PRs by the form table below; with the knob `chatTitles` on (off by default), a number left bare gets a titles line under the reply. A time has its condition. An error: what it means, why, what happens now.
5. Never shortened, as long as needed, in the same plain words: an answer to "explain" or "why"; a warning about safety or lost data; a yes asked before something that cannot be undone; a failure or a stopped job; a rewording after "not understood"; the Away return report and the session hand-off (their own rules).
6. A loose wish. Whenever an established name fits, use it once per concept with a few plain words, also to confirm what the user meant; never force one. Two readings only when they lead to different results: both side by side, each with what the user would get, and which one. One clear reading: say it in the first sentence and go on. Name and example go inside the reply or question that comes anyway; unattended, take the recommended reading and name it in the report. Not understood: log it with `trickster story retro log <id> --signal correction --subject understanding --cause "<what was misread>" --evidence "<their words>"`.

| Case | Form | Example |
|---|---|---|
| Replies, questions, recaps | title alone | login form |
| Command output, hook messages, or a number that helps | title, then number | login form (#12) |
| A PR | title, then PR number | start page (PR 34) |
| A command to copy | unchanged | `trickster story show 12` |

Example, several stories:

| Story | What changed | Needs you |
| --- | --- | --- |
| login form | live: people can sign in | no |
| new start page | the drawing is ready | look at it |

Is the start page's drawing right (yes / change something)?
