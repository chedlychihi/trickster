# Chat messages

Every message to the user: the result first, short, in their language. `messageLines` (profile, default 6; 0: no limit) is the most lines of text or rows.

1. News or not. Say what changed for the user: something finished, broke, was decided, or waits for them. Not news: an agent started, tests written, a commit, a story moved, a plan step. No news: no text at all, never an earlier line again. A closing line the app demands: at most 12 words. A fact is told once; what the app's own box shows is not repeated.
2. Form. The result is the first sentence. One thing: one or two sentences. Two or more: a table `Story | What changed | Needs you`, at most 6 rows, then "and n more". A list only for steps or choices. No opener, no summary, no "next I will". The head of a table and the question do not count in `messageLines`. The start view keeps its own 12 lines, as a table.
3. The question stands last, alone, in full words, one per message. Fixed choices go through the question tool; where it does not reach the user (an agent's report), the choices stand in brackets.
4. Words. What it does for the user, not how it was made: no commit numbers, test counts, file names or agent names, unless asked or needed to act. A story is `#12 (login form)`, a PR `PR 34 (start page)`; a number left bare gets a titles line under the reply (knob `chatTitles`). A time has its condition. An error: what it means, why, what happens now.
5. Never shortened, as long as needed, in the same plain words: an answer to "explain" or "why"; a warning about safety or lost data; a yes asked before something that cannot be undone; a failure or a stopped job; the Away return report and the session hand-off (their own rules).

Example, news after a report: "Nothing new for you; two stories are being built."

Example, several stories:

| Story | What changed | Needs you |
| --- | --- | --- |
| #12 (login form) | live: people can sign in | no |
| #14 (new start page) | the drawing is ready | look at it |

Is the start page's drawing right (yes / change something)?
