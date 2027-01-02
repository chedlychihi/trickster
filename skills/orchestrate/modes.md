# modes (read from the skill's steps)

Two choices, per clone: how much runs (the profile's knobs) and Away (off, or on with an end). `trickster show` prints both
and never asks (a change runs as its own command); `trickster work` prints Away. Say both at start. Offer fewer builders
(`trickster set work.builders 1`) to a busy user or after a usage limit. A setting changes parallelism, never checks.
Every mode has one usage limit, day and night (`notice.md` "Slots").

| Name | Rule |
|---|---|
| weekly stop | `modes.usageCap` (team value, default 85); the owner's `trickster set modes.usageCap <50-100\|off>` for this clone, `--unset` for the team value. The night phrase's `cap` sets this same limit, which stays after the run. |
| day estimate | 12.5% for each day since the user's own weekly reset, at most 100; the day estimate never stops work. The reset day is day 1, a day ends at 06:00 local, last reset = next reset minus 7 days; no reset time: print none. |

| Day (reset Friday night) | Fri | Sat | Sun | Mon | Tue | Wed | Thu | Fri |
|---|---|---|---|---|---|---|---|---|
| Day estimate | 12.5 | 25 | 37.5 | 50 | 62.5 | 75 | 87.5 | 100 |

At the weekly stop no new job starts; the hand-off says "paused: weekly stop N% reached".
Away also has a run limit: the usage at its start plus one day's share (12.5), never past the weekly stop; a start phrase ending
`, cap N` (50 to 100, or `off`) sets it for that run only. Before each job read plan usage and run
`trickster story orchestrate --limits --used <n>`; at the run limit, as at the weekly stop, nothing new starts and running
work finishes. Usage unreadable: only the weekly stop applies, said once.
The knobs (`work.profiles.normal`: `awayHours`, `builders`, `heavy`, `priority`, `stories`, `uxFindings`, `agents`, `recap`) are config rows (`trickster settings`).
Away: the UX round waits for no answer: breaks and `small` proposals are built, `big` ones drawn for the return report (`ux-round.md` "Away").

- **Normal** (`normal`): the slots of `notice.md` (`work.builders` `trickster:builder` agents, 0 to 8, default 2; one Codex job beside them;
  at 0 you build; up to 6 stories in flight); a stronger model for features and shared code, a cheaper one for fixes, text rounds,
  tooling and docs. A tiny-route card: failing-test commit, fix commit, one review.
- **Away**: the one way to work while the user is gone, started and ended only by the user's own chat message (whole
  message); the session and an agent only read it. "night run" phrases work and do the same.
  - Start: "away", "night run", "brb" or "continue until I'm back" (`awayHours`, default 2); "away until 14:00", "night run until 7";
    "away for 3 hours" (at most 24 h). It starts at once, asks nothing: read plan usage, run
    `trickster story orchestrate --limits --used <n>` and `--ready`, start what is ready. A second start phrase only moves the end.
  - "I'm gaming, keep working" is no Away: set heavy 1 and priority low (`work.heavy`, `work.priority`); "done gaming": set them back.
  - The end of the time: no new story starts. Running work is finished whole (review, fix rounds, later parts, merge), as is a
    red main's repair, until a limit is reached; running: a story with an agent, or in a stage from tests to merge. Then
    everything waits with the report ready. Away stays on; the hook says so once.
  - End: only "back", "stop away", "normal mode", "night run off" or "end the session and away", however long ago the time
    was. Running work goes on. Tell only what changed while away (the hook adds it and names the `story status --since` to
    show), never the backlog; any other message keeps Away.
  - Leaving ("I'm off", "good night", Away off): the hook names the phrases and, while points are open, one question: answer them
    now (the leaving block, `SKILL.md`), or go at once.
  - Question rounds run only when the user asks to prepare ("prepare the night"): `preparation.md`, then they send the
    start phrase.
  - A typed "auto merge on" applies at once (the `autoMerge` switch, the user's own); a typed `set …` that loosens no safety
    check passes too. The session sets neither.
- While away:
  - do gap lists and leftovers yourself; only a big screen change, a hard decision, a drop, a decline, a `wont-do`,
    what loosens a safety rule or unfinished rounds wait (after a preparation, the first two take the recommended answer);
  - a round cap: answer it `--unattended`, once per story and run (`notice.md`);
  - proposals and new questions are `proposal` log entries (kind `later`; `story log <id> --kind proposal --exit <exit> "<text>"`), on
    the Inbox item when no story is in play; a choice the spec covers takes the recommended option as a `decision` log
    entry (`--source "unattended: <spec line>"`, never your answer);
  - never add `later: …`, `morning: …` or `Decided: …` steps;
  - never approve a lane, restart the user's dashboard or stop a process they started;
  - a merge needs an approved fact at the PR head and the `autoMerge` switch on; a reviewed, green risky PR then merges by
    itself, from the main conversation or trickster's own start. A config, workflow or permission change and a ship-blocker's
    or hotfix's fix wait for the user;
  - a risky story with an agreed spec starts (card, tests first and security review stay);
  - stop at an empty plan or a limit, list updated, session hand-off saved, then `trickster story status`: it and
    `status.md` are the night report, no other report file.
- Order (specs, builds, ships): enabler first (others wait for it, or it slows every later one), then ready before not
  ready, small before big. A big one starts beside and holds none back. After each merge, order again.
- A night's end: `trickster story orchestrate`, the issue intake, learn and lessons (`batch.md`, "night's end"). At "back":
  one recap of the block (skill `recap`), which opens with the goal ("6 planned, 5 merged") and why the rest is not, then
  skill `questions`, unasked, then what comes next. Nothing open: only what comes next.

Short sessions: after 4-6 merges or ~3 hours, "/clear, then orchestrate".
