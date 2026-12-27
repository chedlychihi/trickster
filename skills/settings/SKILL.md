---
name: settings
description: "Change how trickster works for you. Use when the user wants trickster faster or its messages shorter."
---

# Settings

How trickster works for you: the settings profile of this copy of the project (a ready set, then topics). Setup asks the same
questions the first time, from here. Also for: "settings", "settings profile", "change how trickster works",
"make trickster faster", "shorter messages".

Questions, options and values come from `trickster settings --ready [<set>] --json`; keep no copy. Each question keeps the option order; add
"(Recommended)" to the `recommended` one, "(now)" to the `now` one.

1. **The set** (question tool, one choice): "How should trickster work for you? Only this copy of the project changes. You can change it at any
   time." Options: each of `sets`, its `line` under it;
   offer `balanced` as "Balanced (Recommended)".
   **The place**: where a `--json` has `place`, ask it right after the set, whatever set (setup: at step 8), and add `place=<id>` to steps 3 and 4.
2. **"Want to adjust something?"** (multi-select, none is fine): the `topics` labels. Then one round for each ticked topic, from
   `trickster settings --ready <set> --json`. After the pace round, one text, no question: `Only you can type these, at any time: "auto merge on"
   (approved work merges by itself), "auto look on" (checked screens merge without your Look OK), "night run until 08:00".`
3. **Show.** `trickster settings --ready [<set>] [<id>=<option> …]` writes nothing: show its lines.
4. **Write.** Run the same words with `trickster set --ready …`: Claude Code's permission prompt is the yes, one for all answers. Declined:
   nothing is written; say so and go on. Report its lines. `in effect`: a script enforces it. `saved; Claude follows it`: a rule you follow,
   never call it in effect. No git yet: say in one line that this was skipped, and that `/trickster:settings` does it later.

**Later** (`/trickster:settings`, or plain words like "make trickster faster", "shorter messages"): go straight to the topic, else the first
question. A single wish is one answer (no set), then steps 3 and 4, not a round.
In a night run or Away a change by command waits: the user sends `set <key> <value>` or `work <profile>` alone in chat; it
applies unless it loosens a safety check.

**Ship and merge** ("ask me before a merge", "stop asking"): one question, "May trickster open and merge pull requests without asking you
each time?" Say with it: "No" stops a night run at its first pull request, and does not stop what auto merge starts by itself. No:
`trickster setup --ship ask`; Yes: `trickster setup --ship free` (at a first setup Yes runs nothing). It writes the shared
`.claude/settings.json`, so it goes in a PR.
