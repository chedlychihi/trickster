<!-- template: spec v3 -->
# Feature spec: the agents band (#937)

Goal: every trickster user sees above the message box who is working, on what and for how long, in the desktop app,
in VS Code and in the terminal, with no setup step.

## Spec values

1. The band comes with trickster's plugin (`hooks/hooks.json`, `modules`). It shows after the plugin's normal update and
   a reload; nothing is written to the user's settings.
2. It stands above the message box and takes no space while nothing runs. It shows this session's agents only.
3. Thin by default: one label per agent with an icon, the role, `#<story>` (no story: the job, cut at 20 characters)
   and the time. Labels fill a line before a second one starts. Background tasks are one label together
   (`3 background tasks`; a single one by its name). "Details" opens one row per agent, at most 5, then `and N more`;
   "Less" closes it. The choice holds for the session.
4. A row in Details: story, job, role, model, time, and `usually N min` with a bar once two agents of that role have
   ended in this session (the middle of their times). Before that it says `working`, never a guessed progress.
5. States: running; `waits for its own work`; done (green) and failed or stopped (red), which stay 3 minutes and then go.
6. The colour of a role is the `color:` of `agents/<role>.md`, the same as in the status line and on the dashboard;
   a role of another plugin, or an unknown one, is grey with a plain icon. `trickster:builder` and `builder` are one role.
7. The desktop app, VS Code and the mobile app draw it as a picture with a text description for screen readers; the
   terminal draws the same facts as coloured text, one line per agent. It reads well on a light and a dark background
   and stands still under "reduce motion".
8. What other plugins show in the same place stays, below the band.
9. No agent twice in the terminal: where the band draws, the status line of #785 leaves its agent rows out and keeps its
   first line. Where the running Claude Code cannot draw the band, the status line stays as it is today.
10. A Claude Code too old for `modules` loads the rest of trickster as today: no error, no missing hook.
11. `ui.agentsBand` (default on) turns it off for a project. A failure in the band never stops a prompt, a tool or an agent.
12. A job's name is shown as text: markup in it is escaped, control characters are removed.

## Targets

- `docs/specs/pictures/agents-band-1.png`: thin, five jobs (two lines) and two jobs (one line), sample data.
- `docs/specs/pictures/agents-band-2.png`: Details, sample data.

## Reuse

The owner's own plugin `work-board` 0.3.0 is the working model (its rows, pills and tests move here, then the owner turns
theirs off). Colours from `agents/*.md`. The status line's age colours and cut rules (`scripts/hooks/statusline.js`).

## Touches

`hooks/hooks.json`, a new `hooks/band/` (module, rows, picture), `scripts/hooks/statusline.js`, the config's keys and
their check, `docs/` (one line where the status line is described), `test/` for each, `docs/changes/937-agents-band.md`.

Threat model: hostile text in a job, branch or model name; the band hiding another plugin's line; the band breaking a
session on an older Claude Code; the module reaching files or programs (it needs none: agents and times come from Claude
Code itself).

## Alternatives and non-goals

A side pane (takes the place of the app's own panes; the owner dropped it on 21-11). A line of `subagentStatusLine`
(terminal only). Not built: stopping an agent from the band, other sessions' agents, cost or tokens per agent.

## Design probe

Uncovered: an agent started before the plugin was reloaded has no start time; it shows without one.
General form: one list of rows, two ways to draw it.
Wins: no new state file, no hook process; the facts come from Claude Code.
Cost: one check every 15 s in the session, no child process.
Changeability: rows are made in one pure function, the two drawings only read them.

## Open facts for the build

Which Claude Code version first loads `modules` (value 10), how the status line can tell that the band draws (value 9),
and whether the package's secret scan, code audit and size ceiling accept a `.tsx` file are read from the tools, not assumed.

## Rollout

Merge, the dev channel gets it at once, then a first real run in all three: the app, a terminal, VS Code.

## Test plan

- Rule tests of the rows: role names with and without the plugin's, story and job, times, the middle time after two ended
  runs, states and the 3 minutes, unknown roles, hostile text.
- Rule tests of the picture: height for 1, 3 and 5 agents, escaped text.
- Surface test (`claude plugin test` where Claude Code is there, else skipped with a line): desktop, VS Code and terminal
  each draw an agent; another plugin's line stays; off by config draws nothing.
- Status line: agent rows gone where the band draws, unchanged where it cannot.
- A colour in the band for every `agents/*.md`, equal to its `color:`.
- First real run: two agents at work, seen in the app, in a terminal and in VS Code.

## Status

14-12: drafted from the owner's words ("it should be for all users of trickster too, either using the app or the
terminal / VS Code"; thin, because the big rows took too much space). Next: the critic, then the owner's yes.
