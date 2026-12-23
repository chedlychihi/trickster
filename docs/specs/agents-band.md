<!-- template: spec v4 -->
# The agents band for every user (story #937)

> Since #1197 the rows, the height, how long a row stays and the compact view are in `docs/specs/menu-section.md`, Spec values 1 to 4; they replace Spec values 2 to 4 here.

Feature: above the message box stands who is working, on what and for how long, for every trickster user, in the desktop app, in VS Code and in the terminal, with no setup step.
Targets: `docs/specs/pictures/agents-band-1.png@f3c3e83`, `-2.png@12d46a8`, `-3.png@1f7f038`, `-4.png@7562cb7` (owner confirmed)
Pictures: thin, Details, terminal, narrow; sample data; the grey words in brackets belong to the sheet, not to the band
Goal: the owner, 14-12: "if should be for all users of trickster too, either using the app or the terminal /vscode"; thin, because the big rows took too much space.
Who: everyone who works with trickster's agents.
Flow:
  1. trickster is updated and the plugins reloaded → the band is there when an agent runs
  2. One label per agent; Details opens rows with the job, the model and the usual time
  3. An agent ends → its label says so for 3 minutes, then goes
Who can do what: the band only shows; it starts, stops and writes nothing.
Created / changed: nothing on disk; the open or closed state is kept for the session.
Ends / cleanup: none.
Settings: `agentsBand` (top level, default on; not under `ui`, which turns the picture gates on).
Notifications: none.
Reuse: the owner's own plugin `work-board` 0.3.1 as the working model (rows, labels, tests), the colours of `agents/*.md`, the cut and clean rules of `scripts/hooks/statusline.js`.
Not included: stopping an agent from the band; agents of other sessions; cost and tokens per agent; a pane at the side (the owner dropped it on 21-11).
Open questions: none.

## Use cases

- A user wants to see who works on what when agents run → Spec value 1
- A user wants their screen for themselves when nothing runs → Spec value 2
- A user wants to know whether an agent takes longer than usual when they wait → Spec value 3
- A user wants to notice a failed agent when they look again → Spec value 4
- A terminal user wants the same facts without seeing them twice when the status line shows agents too → Spec value 6
- A user of an older Claude Code wants everything else to work when the band cannot → Spec value 7
- A project wants it off when its team does not like it → Spec value 8

## User journeys

First and daily:
- 1. two agents start 2. two labels stand above the message box 3. Details opens two rows 4. one ends and its label turns to done, then goes → test: agents-band
Failure and recovery:
- 1. an agent is stopped or fails 2. its label has its own icon and the word, not only a colour → test: agents-band
- 1. the band itself fails 2. the prompt, the tools and the agents go on → test: agents-band
Another person or machine:
- 1. a teammate in a terminal sees the same agents as text 2. the status line leaves them out → test: agents-band
Leaving and off:
- 1. `agentsBand` is off 2. no band, the status line shows its agents as today → test: agents-band

## Spec values

1. It comes with trickster's plugin (`hooks/hooks.json`, `modules`) and stands above the message box. One label per agent of this session: icon, role, `#<story>` (no story: the job, cut at 20 characters), time. Background commands are one label together (`3 background tasks`, a single one by its name, cut at 20 characters, no role); they are told from agents by Claude Code's own task number.
2. It takes no space while nothing runs. Closed it has at most two lines of labels, then `+N more`, and "Details" after the last one, "Less" under the open rows (#954: beside them the chat could not be scrolled) (a button, 24 px high, with keyboard focus and a name for screen readers). Order, here and in Details: failed, stopped, waits, running with the longest first, done; so `+N more` hides running and done ones first; the order changes only when a state does, never by the clock alone. A done label has the check and the word `done`. Under about 480 wide a row puts time and state under the title and cuts the title. What other plugins show in the same place stays, below it.
3. "Details" opens one row per agent, one line each when they do not all fit (#955), never more than its place holds, then `+N more`; its head counts agents and background commands; "Less" closes it; the choice holds for the session. A row: story, job, role, model, time, and `usually N min` with a neutral bar once two agents of that role have ended in this session (the middle of their times); before that the word `working`, at every width, never a guessed progress.
4. States come from Claude Code's own report of the agent: running; `waits for its own work` (a label shows its time alone, as a running one; the owner, 14-12, #954); done; `failed` or `stopped`, each with its own icon and word, the same for every role, since red is a role's colour too: failed a filled chip, stopped an outlined one. Failed and stopped stay 3 minutes; done stays 3 minutes only when the agent ran over 1 minute.
5. Look: as the targets. One table each for colours, icons and shown names per role (18 today; a colour that repeats is told apart by icon and name), and for how a time is written (`<1 min`, `N min`, `1 h 05`). The colour is the `color:` of `agents/<role>.md`; a role without a prefix or with `trickster:` is trickster's, any other is grey with a plain icon and its own name. Labels have a filled ground mixed from the role's colour, so the text has a contrast of 4.5 or more on a light and a dark app; nothing pulses or moves. The app, VS Code and the mobile app draw a picture with a text for screen readers. The terminal draws the same facts as text in its own colour, only the marks (● ✓ ✗ ■ …) are coloured, at most 5 rows; in a narrow one the job is cut first, then `usually` goes, state and time never wrap.
6. No agent twice in the terminal: the band takes trickster's agent rows out of the status line while it draws (it recognises them by a mark the status line gives them) and leaves every other line. Where the band cannot draw, the status line is as today.
7. A Claude Code that does not know `modules` (before 2.1.287 by its notes; tested with 2.1.332) loads the rest of trickster as today: no error, no missing hook. The plugin's file does not ask for a version.
8. `agentsBand: false` turns it off for a project. An error in the band is caught: it draws nothing and stops no prompt, tool or agent. Text of a job or a role is cleaned of control signs and shown as text, never as markup.

## Touches

**Files and callers**: `hooks/hooks.json`, new `hooks/band/` (the module, the rows, the drawing), `scripts/hooks/statusline.js` (the mark), the config's keys and their check, the list of files the package holds and the code audit's file kinds, one line in the docs of the status line.
**Old tests**: those of the status line, the hooks file, the config and the package.
**Lanes**: unit, docs, hooks, the size of the install.
**Build items**: 3: the rows; the two drawings with the status line; the setting and the package.
**In flight**: the short messages (`rules/`, another hook) do not touch these files.

## Alternatives and non-goals

A line of the terminal's status line only: nothing in the app. A pane: takes the place of the app's own. Reading trickster's own agent list: a file read each second, and wrong for agents trickster did not start.

## Design probe

Uncovered: an agent started before the plugins were reloaded has no start time; it shows without one
General form: one list of rows, two ways to draw it
Wins: no state file, no process
Cost: a look every 15 seconds in the session
Changeability: a new role needs its agent file only; a new icon one line
Not applied: the same rows on the dashboard; it has its own source

## Rollout

The dev channel gets it at the next version. The owner turns their own plugin `work-board` off then, so no agent shows twice. Undo: `agentsBand: false`.

## Contract

New: the key `agentsBand`; a mark on the status line's agent rows. Kept: everything else.

## Test plan

Threat model: hostile text in a job, branch or model name; the band hiding another plugin's line; the band breaking a session; the module reaching files or programs (a test reads its sources: it uses none).
Journey agents-band (`test/journeys/agents-band.test.js`): the rows and both drawings from recorded reports of agents: two running, one done after 30 seconds and one after 5 minutes, one failed, one stopped, one waiting, seven at once, background commands, a foreign role, hostile text; the status line's rows taken out and another plugin's line kept; off by config; an error inside.
Rules (unit tests): each role of `agents/*.md` has its colour, icon and name; contrast of every label on light and dark; times and the usual time.
With Claude Code at hand `claude plugin test` runs the module's own test; without it the test says that it was skipped.
First real run: two agents, seen in the app, in a terminal and in VS Code.
Test files: `test/journeys/agents-band.test.js`, `test/unit/agents-band-rules.test.js`, helper `test/helpers/band-view.js`

## Critique

Scope: the owner's words and the thin form they asked for on 14-12.
Critic: spec-reviewer 14-12 at ecc6e5c1, 8 findings
- How the status line knows that the band draws → Spec value 6: the band cuts the rows itself
- The key under `ui` turns picture gates on → Spec value 8: top level
- A stopped agent was green → Spec value 4
- Done labels pile up; red alone says nothing → Spec value 4
- No upper limit for labels → Spec value 2, 3 and 5
- Contrast and the light app → Spec value 5
- Colours, icons and names had no table → Spec value 5
- Background work told by its name → Spec value 1
Draft read of the first pictures (37579f875): five points, all taken: the order, "Details", narrow, the bar's colour, the sheet's captions.
Draft read: ux-reviewer 14-12 at b48e24a52
Owner: recommended answers, unattended 14-12, values 2788fe93, main 40089ee2c

## Status

14-12: critic, draft read and second read worked in. Tests first: 6e8727a3. Built: the module, the rows, both drawings, the status line's mark, the key. Next: the look in the app, VS Code and a terminal after the merge.
