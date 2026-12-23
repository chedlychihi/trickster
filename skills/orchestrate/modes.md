# modes (read from the skill's steps)

Two choices, per clone: the work profile (how much runs) and away (off, or on until a
time). `trickster work` prints both; `trickster work <profile>` sets the profile (unset: `work.default`, normal);
`trickster work --away <hours|HH:MM|open|off>` sets away on top of any profile. Say both at session start. Offer `light`
when the user is busy or a usage limit hit. A profile changes parallelism, never the checks.
Every mode has three usage limits, each on its own (`notice.md` "Slots"):
- night cap: percent of the weekly plan limit for one night run, given only with its phrase; it ends with that night run;
- weekly stop: `modes.usageCap` (team value, default 85); the owner's `trickster set modes.usageCap <50-100|off>` for this clone, `--unset` for the team value;
- day estimate: 12.5% for each day since the user's own weekly reset, at most 100; the day estimate never stops work. The reset day is day 1, a day ends at 06:00 local, last reset = next reset minus 7 days; no reset time: print none.

| Day (reset Friday night) | Fri | Sat | Sun | Mon | Tue | Wed | Thu | Fri |
|---|---|---|---|---|---|---|---|---|
| Day estimate | 12.5 | 25 | 37.5 | 50 | 62.5 | 75 | 87.5 | 100 |

At or over the night cap or the weekly stop no new job starts; the hand-off says "paused: night cap N% reached" or "paused: weekly stop N% reached".
Each profile's knobs (`work.profiles.<name>`: `builders`, `heavy`, `priority`, `stories`, `uxFindings`, `agents`, `recap`) are config rows, so a project edits them; `trickster settings` lists them all.
Away or a night run: the UX round runs and no answer is waited for: breaks and `small` proposals are built, `big` ones are drawn and wait in the return report (`ux-round.md` "Away and night").

- **Light** (`light`): no builder agent (you build; one Codex job beside you), one heavy job, 2 stories in flight, agents' own work at low priority (never a check, ship
  or merge lane). On a tiny-route card the failing-test and fix commits come one after the other, then one review at the end.
  Meanwhile the next 2-3 specs are prepared, each on its own local branch.
- **Normal** (`normal`): the slots of `notice.md` (2 `trickster:builder` agents, up to 6 stories in flight); a stronger model for features and
  shared code, a cheaper one for fixes, text rounds, tooling and docs.
- **Turbo** (`turbo`): 3 builders, every slot proposed at once (still the user's pick), up to 8 stories in flight; the main conversation reads
  reports only.
- **Away**: the user is gone, gaming or asleep. It is a switch, not a pace: the profile decides how much runs.
  The owner's words:
  - "I'm gaming, keep working": `trickster work light`; away stays off.
  - "away until 12": `trickster work --away 12:00` (the profile stays); "away for 3 hours": `--away 3`.
  - "away", "brb" or "continue until I'm back": `trickster work --away open`: open-ended, at most 24 h; no block, no new plan; the
    current plan and slots go on (with no plan in flight, ask for one first and start nothing). More than 24 h is refused.
- **Night run**: unattended until a clock time, in the clone's own profile (normal unless the owner set another); no Away.
  - "night" or "until morning": the attended block first (`SKILL.md`), then three stages before the morning's recap:

    | Stage | When | What |
    |---|---|---|
    | Round | the user says a night is coming, or accepts the offer | one round of at most 4: focus (tracks or the line), how many stories, until when (else `modes.morning`), what next if it is done early; recommended answers from the line and last night's merges |
    | Prep | until the night phrase | each story of the night gets its spec, critic and answers, most urgent first; open points in one round; a table: the stories in build order, size, ready or not |
    | Build | from the typed night phrase | only ready stories; the others are specced beside it and named |

  - Order (flow) for specs, builds and ships, inside the focus: enabler first (others wait for it, or it takes time out of
    every later story), then shortest job first: ready before not ready, small before big (build items). A big story starts
    beside the small ones and never holds a finished one back. After each merge the rest is ordered again.
  - The answers go on the line (`trickster story line after <id> --goal "<goal>" --until <clock>`).
  - The phrase typed with no round before: the round comes at once; no answer in 10 minutes: the recommended ones, said in the recap.
  - The morning recap starts with the goal ("6 planned, 5 merged") and why the rest is not.
  - The owner types "night run until HH:MM", or with a night cap "night run until HH:MM, cap X" (the `nightRun` switch) and, to merge, "auto merge on" (the `autoMerge` switch);
    the session sets neither. Both also pass in Away, and a typed "auto merge on" stays.
  - It lapses by itself at its time, with nothing to end or return from; "night run off" ends it sooner, as does "end the session and the night run".
    At its end time start nothing new and merge nothing until the owner's next message.
- Unattended, in either (Away, or `nightRun` on and not past its end; a night starts at the later turn-on of those still on):
  - do the batch's gap lists and leftovers yourself; only a big screen change or a hard decision waits;
  - a round cap: answer it `--unattended`, once per story and night (`notice.md`);
  - proposals and new questions are `proposal` log entries (kind `later`; `story log <id> --kind proposal --exit <exit> "<text>"`), on
    the Inbox item when no story is in play; a choice the spec covers takes the recommended option as a `decision` log
    entry (`--source "<the spec line>"`);
  - never add `later: …`, `morning: …` or `Decided: …` steps;
  - never approve a lane, restart the user's dashboard or stop a process they started (in a night run no hold stops the
    first two: this rule does);
  - a merge needs an approved fact at the PR head, the `autoMerge` switch on and a PR that changes no
    `trickster.config.json`, `.github/**` or `.claude/settings*.json`. Away follows `work.awayMerge` (`any`, `train`, `none`; the base's config), from the
    main conversation only, and after away's time ran out it waits for the owner's next message. A night run also merges
    a risky PR until its time, from the main conversation only, and leaves a ship-blocker's or hotfix's fix for the owner;
    `work.awayMerge` does not apply to it;
  - stop at the length, an empty plan or a usage limit (the night cap or the weekly stop), with the list updated and a session hand-off
    saved, then run `trickster story status`: that output and `status.md` are the night report, no other report file is written.
- A night run or an Away block ends with one recap of it (skill `recap`), then skill `questions`, unasked, then what comes
  next. Nothing open: only what comes next. Also when "night run off" ended it.
- Only a whole-message "back", "stop away" or "normal mode" ends Away (the keys unset; from profile `night` it returns to
  `work.default`): tell only what changed while away (the hook adds it and names the `story status --since` to show), never the
  backlog; any other message, a request included, keeps it.

Sessions are short: after 4-6 merges or ~3 hours, "/clear, then orchestrate".
