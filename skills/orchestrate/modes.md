# modes (read from the skill's steps)

Two choices, per clone (docs/specs/work-profiles.md): the work profile (how much runs) and away (off, or on until a
time). `trickster work` prints both; `trickster work <profile>` sets the profile (unset: `work.default`, normal);
`trickster work --away <hours|HH:MM|open|off>` sets away on top of any profile. Say both at session start. Offer `light`
when the user is busy or a usage limit hit. A profile changes parallelism, never the checks. Every mode is paced by
`modes.usageCap` (`notice.md` "Slots"): at or over it no new job starts, and the hand-off says "paused at <n>% weekly usage".
Each profile's knobs (`work.profiles.<name>`: `builders`, `heavy`, `priority`, `stories`, `uxFindings`) are config rows, so a project edits them.
Away: no UX round before the merge; its numbers become one story `UX round: <screen>` per screen (`ux-round.md`).

- **Light** (`light`): one `trickster:builder`, one heavy job, 2 stories in flight, agents' own work at low priority (never a check, ship
  or merge lane). On a tiny-route card the failing-test and fix commits come one after the other, then one review at the end.
  Meanwhile the next 2-3 specs are prepared, each on its own local branch.
- **Normal** (`normal`): the slots of `notice.md` (2 `trickster:builder` agents, up to 6 stories in flight); a stronger model for features and
  shared code, a cheaper one for fixes, text rounds, tooling and docs.
- **Turbo** (`turbo`): 3 builders, every slot proposed at once (still the user's pick), up to 8 stories in flight; the main conversation reads
  reports only.
- **Away**: the user is gone, gaming or asleep. It is a switch, not a pace: the profile decides how much runs.
  A night is a way into Away, a kind of Away (#1072): the same holds, profile `night`, a longer timer (`work.profiles.night.until`, default 12:00) and a weekly usage cap.
  Starting Away or a night asks two things once: "auto merge on?" and the weekly cap (default `work.profiles.night.weeklyCap`, else the day's pace line).
  Set the answers only after the owner's yes: `trickster work night [HH:MM] --auto-merge on|off --cap <pct>` (also `work --away <t> --auto-merge on|off`).
  The answers lapse with that Away or night; the owner's typed "auto merge on|off" and "night run until <time>" pass in Away and a typed "auto merge on" stays. The owner's words:
  - "I'm gaming, keep working": `trickster work light`; away stays off.
  - "away until 12": `trickster work --away 12:00` (the profile stays); "away for 3 hours": `--away 3`.
  - "away", "brb" or "continue until I'm back": `trickster work --away open`: open-ended, at most 24 h; no block, no new plan; the
    current plan and slots go on (with no plan in flight, ask for one first and start nothing). More than 24 h is refused.
  - "night" or "until morning": the attended block first (`SKILL.md`), then a plan agreed with a length (`modes.awayLengths`, or until
    the night's `until`, 12:00): stories in order with estimates that fit, every spec Q&A done; `trickster work night`, asking "auto merge on?" and the cap first.
  Then unattended, either way:
  - proposals and new questions are `proposal` log entries (kind `later`; `story log <id> --kind proposal --exit <exit> "<text>"`), on
    the Inbox item when no story is in play; a choice the spec covers takes the recommended option as a `decision` log
    entry (`--source "<the spec line>"`);
  - never add `later: …`, `morning: …` or `Decided: …` steps;
  - never approve a lane, restart the user's dashboard or stop a process they started; a merge, single or train, follows
    `work.awayMerge` (`any`, `train`, `none`; the base's config): it needs an approved fact at the PR head, the autoMerge switch
    on (the start's answer or the owner's typed word; a night also merges a risky PR, from the main conversation only), a PR that changes neither `trickster.config.json` nor `.github/**`, and the main conversation; after away's time ran out it waits
    for the owner's next message;
  - stop at the length, an empty plan or a usage limit (a night's cap: `trickster.awayCap`, shown by `notice.md`), with the list updated and a session hand-off saved, then run
    `trickster story status`: that output and `status.md` are the night report, no other report file is written; away
    stays until the user ends it;
  - only a whole-message "back", "stop away" or "normal mode" ends Away (the keys unset; from `night` the profile returns to
    `work.default`): tell only what changed while away (the hook adds it and names the `story status --since` to show), never the
    backlog; any other message, a request included, keeps it (docs/specs/switch-part-d.md, value 5).

Sessions are short: a batch ends after 4-6 merges or ~3 hours, then "Batch done: /clear".
