# modes (read from the skill's steps)

`git config trickster.mode <mode>` sets this clone's mode; unset: the config's `modes.default` (Normal). Say it at
session start. Offer Light when the user is busy or a usage limit hit. A mode changes parallelism, never the checks.
Every mode is paced by `modes.usageCap` (`notice.md` "Slots"): at or over it no new job starts, and the hand-off says
"paused at <n>% weekly usage".

- **Light**: one topic in flight, built by the main conversation itself (the failing tests by `trickster:test-writer`,
  `trickster:card-reviewer` on every build and fix). On a tiny-route card the main conversation writes the failing-test
  and fix commits itself, then one review at the end. Meanwhile the next 2-3 specs are prepared, each on its own local branch.
- **Normal**: the slots of `notice.md` (2 `trickster:builder` agents); a stronger model for features and shared code, a cheaper one for
  fixes, text rounds, tooling and docs.
- **Turbo**: every slot proposed at once (still the user's pick); the main conversation reads reports only.
- **Away**: the user is gone, gaming or asleep. Night is not a mode: night is a way into Away. Two ways in, one rule
  list:
  - **night** (the user says "night", "until morning" or picks a length): the attended block first (`SKILL.md`), then a
    plan agreed with a length (`modes.awayLengths`, or until `modes.morning`): stories in order with estimates that fit,
    every spec Q&A done. `git config trickster.mode away` and `trickster.awayUntil <ISO time>` (checked on every read;
    past it the mode is `modes.default` again); `git config trickster.mode night` alone means until the next morning.
  - **away** (the user says "away", "brb" or "continue until I'm back"): no block, no new plan; the current plan and
    slots go on (with no plan in flight, ask for one first and start nothing). `git config trickster.mode away` with no
    `awayUntil`: open-ended, at most 24 h from `trickster.awayStarted`. A length or "until morning" makes it a night.
  Then unattended, either way:
  - one heavy job at a time (a Codex run, a collect or a ship check; never more check-running agents than `heavySlots`), one `trickster:builder`; agents' own work at
    below-normal priority (`modes.awayPriority`), never a check, ship or merge lane (normal priority);
  - proposals and new questions are `proposal` log entries (kind `later`; `story log <id> --kind proposal --exit <exit> "<text>"`), on
    the Inbox item when no story is in play; a choice the spec covers takes the recommended option as a `decision` log
    entry (`--source "<the spec line>"`);
  - never add `later: …`, `morning: …` or `Decided: …` steps;
  - never merge a single PR (`trickster merge <pr>`), approve a lane, restart the user's dashboard or stop a process they
    started; a merge train (`trickster merge --train`) may merge by the start rule of `batch.md`;
  - stop at the length, an empty plan or a usage limit, with the list updated and a session hand-off saved, then run
    `trickster story status`: that output and `status.md` are the night report, no other report file is written; the mode
    stays until the user ends it;
  - only a whole-message "back", "stop away" or "normal mode" ends Away (mode back to `modes.default`, the keys unset):
    tell only what changed while away (the hook adds it and names the `story status --since` to show), never the backlog; any other message, a request included, keeps it (docs/specs/switch-part-d.md, value 5).

Sessions are short: a batch ends after 4-6 merges or ~3 hours, then "Batch done: /clear".
