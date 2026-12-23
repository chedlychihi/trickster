---
name: recap
description: "Use when the user types /recap or asks what is new or changed, and when a night run or Away block ends, or the line is reached."
---

# Recap

What is new and what it does for the user, printed by the command. Show its output unchanged, as the whole answer. After a night run one goal line
("6 planned, 5 merged", and why the rest is not) comes before it; the output itself stays unchanged.

## When

| When | Command |
|---|---|
| A night run or an Away block ends | `trickster story recap --next`, one recap of the whole block |
| Line reached, only when the user is there | `trickster story recap --next` |
| The user asks | `trickster story recap`, the last 24 hours; `/recap 7d` is `--since 7d` (also `24h`, `handoff`, a date) |

`--all` lists the small fixes and every entry. The work profile's `recap` is `auto` (default) or `ask`: with `ask`,
`--next` prints no recap, only a request does.

## A story without a line

`--next` then prints only one write command per story. Read each with `trickster story show <id>`, run the command,
then run `--next` again. Asked for a period, a story without a line stands there by its title: write it when the user
wants it described.

`trickster story recap <id> new|better|fixed "<what is new>" "<what it does for the user>"`

## Writing a line

- One sentence each, at most 140 characters, in the words of the project's user: what they see or can do now.
- No story or pull request number, no file name, no word only the builders use.
- `new`: something they could not do before. `better`: something they did is now easier or faster. `fixed`: something
  that did not work does.
- A story whose user is only the agent or the team is `fixed`; so is a part the user cannot see on its own.
- Say only what the story shows. No number you did not measure.
