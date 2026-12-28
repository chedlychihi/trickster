# modes (read from the skill's steps)

Two choices, per clone: the work profile (how much runs) and away (off, or on until a
time). `trickster show` prints both and never asks (a change runs as its own command); `trickster work <profile>` sets the profile (unset: `work.default`, normal);
`trickster work --away <hours|HH:MM|open|off>` sets away on top of any profile. Say both at start. Offer `light`
to a busy user or after a usage limit. A profile changes parallelism, never checks.
Every mode has one usage limit, day and night (`notice.md` "Slots").

| Name | Rule |
|---|---|
| weekly stop | `modes.usageCap` (team value, default 85); the owner's `trickster set modes.usageCap <50-100\|off>` for this clone, `--unset` for the team value. The night phrase's `cap` sets this same limit, which stays after the run. |
| day estimate | 12.5% for each day since the user's own weekly reset, at most 100; the day estimate never stops work. The reset day is day 1, a day ends at 06:00 local, last reset = next reset minus 7 days; no reset time: print none. |

| Day (reset Friday night) | Fri | Sat | Sun | Mon | Tue | Wed | Thu | Fri |
|---|---|---|---|---|---|---|---|---|
| Day estimate | 12.5 | 25 | 37.5 | 50 | 62.5 | 75 | 87.5 | 100 |

At the weekly stop no new job starts; the hand-off says "paused: weekly stop N% reached".
Each profile's knobs (`work.profiles.<name>`: `builders`, `heavy`, `priority`, `stories`, `uxFindings`, `agents`, `recap`) are config rows (`trickster settings`).
Away or a night run: the UX round waits for no answer: breaks and `small` proposals are built, `big` ones drawn for the return report (`ux-round.md` "Away and night"). Under `autoLook` an approved screen merges with no Look and the return report carries its pictures (skill `ship-a-branch`).

- **Light** (`light`): no builder agent (you build; one Codex job beside you), one heavy job, 2 stories in flight, agents' own work at low priority (never a check, ship
  or merge lane). A tiny-route card: failing-test commit, fix commit, one review.
- **Normal** (`normal`): the slots of `notice.md` (2 `trickster:builder` agents, up to 6 stories in flight); a stronger model for features and
  shared code, a cheaper one for fixes, text rounds, tooling and docs.
- **Turbo** (`turbo`): 3 builders, every slot proposed at once (still the user's pick), up to 8 stories in flight; the main conversation reads
  only reports.
- **Away**: the user is gone, gaming or asleep; a switch, not a pace (the profile decides how much runs). The owner's words:
  - "I'm gaming, keep working": `trickster work light`, not away.
  - "away until 12": `trickster work --away 12:00` (the profile stays); "away for 3 hours": `--away 3`.
  - "away", "brb" or "continue until I'm back": `trickster work --away open`: open-ended, at most 24 h; no block, no new plan; the
    plan and slots go on (no plan in flight: ask for one, start nothing). Over 24 h is refused.
- **Night run**: unattended until a clock time, in the clone's own profile (normal unless set); no Away.
  - "night", "until morning" or a yes to the offer: the attended block (`SKILL.md`), then in order:
    1. Round, at most 4 questions: focus (tracks or the line), how many stories, until when (else `modes.morning`), what if done
       early; recommend from the line and last night's merges. Answers go on the line (`story line after <id> --goal --until`).
    2. Prep, until the night phrase: first questions of every planned story, then specs and critiques, then one answer session; a table: build order, size, ready.
    3. Build, from the typed phrase: ready stories only; others are specced beside, named.
  - Order (specs, builds, ships), in the focus: enabler first (others wait for it, or it slows every later one), then ready
    before not ready, small before big. A big one starts beside and holds none back. After each merge, order again.
  - Preparation (`preparation.md`), after the phrase or `work --away <time>`: `story orchestrate --ready`, one message with every open
    question, after 10 minutes the recommended answers.
  - The morning recap starts with the goal ("6 planned, 5 merged") and why the rest is not.
  - The owner types "night run until HH:MM", or sets the same weekly stop with "night run until HH:MM, cap <50-100|off>" (the `nightRun` switch) and, to merge, "auto merge on" (the `autoMerge` switch);
    the session sets neither. Both pass in Away too; a typed "auto merge on" stays. So does a typed `set …` or `work <profile>` that loosens no safety check.
  - It lapses at its time; "night run off" ends it sooner, as does "end the session and the night run".
    30 minutes before its end start nothing new: only the last merges, then the night's end below. The list is done early: move
    the next ready stories above the line and go on.
    At its end time start nothing new and merge nothing until the owner's next message.
- Unattended, in either (Away, or `nightRun` on and not past its end; a night starts at the later turn-on of those still on):
  - do gap lists and leftovers yourself; only a big screen change, a hard decision, a drop, a decline, a `wont-do`,
    what loosens a safety rule or an unanswered first round waits (a night run, after its preparation, takes the
    recommended answer for the first two);
  - a round cap: answer it `--unattended`, once per story and night (`notice.md`);
  - proposals and new questions are `proposal` log entries (kind `later`; `story log <id> --kind proposal --exit <exit> "<text>"`), on
    the Inbox item when no story is in play; a choice the spec covers takes the recommended option as a `decision` log
    entry (`--source "unattended: <spec line>"`, never your answer);
  - never add `later: …`, `morning: …` or `Decided: …` steps;
  - never approve a lane, restart the user's dashboard or stop a process they started (in a night run no hold stops the
    first two: this rule does);
  - a merge needs an approved fact at the PR head, the `autoMerge` switch on and a PR that changes no
    `trickster.config.json`, `.github/**` or `.claude/settings*.json`. Away follows `work.awayMerge` (`any`, `train`, `none`; the base's config), from the
    main conversation only, and after away's time ran out it waits for the owner's next message. A night run also starts
    risky stories whose spec the owner agreed (card, tests first and security review stay), and merges risky PRs until its
    time, from the main conversation or trickster's own start, and leaves a ship-blocker's or hotfix's fix for the owner;
    `work.awayMerge` does not apply to it;
  - stop at the length, an empty plan or the weekly stop (`modes.usageCap`), list updated, session hand-off saved,
    then `trickster story status`: it and `status.md` are the night report, no other report file.
- A night's end: `trickster story orchestrate`, the issue intake, learn and lessons (`batch.md`, "night's end"), then the
  lens pair (`batch.md`, "Line reached"); an Away block ends with the lens pair too. A night run or an Away block ends with one recap of it (skill `recap`), then skill `questions`, unasked, then what comes
  next. Nothing open: only what comes next. Also when "night run off" ended it.
- Only a whole-message "back", "stop away" or "normal mode" ends Away (keys unset; profile `night` returns to
  `work.default`): tell only what changed while away (the hook adds it and names the `story status --since` to show), never the
  backlog; any other message keeps it.

Short sessions: after 4-6 merges or ~3 hours, "/clear, then orchestrate".
