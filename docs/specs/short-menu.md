<!-- template: spec -->
# A short menu, and skills that start by themselves

Belongs to `role-quality.md`, part H. The concept: **progressive disclosure** (show what someone needs now, the rest works in the background).

The user, 24-12: "other users type /trickster: and see a lot of commands like checkup, assess … but some of them were meant to be part of the workflow, auto triggered (not only by command, which are unfamiliar to other users)". To the play-back (7 visible, a real trigger for each hidden one or it goes, the health check names one that never starts): "Yes, before release".

## Today
28 of the 29 skills stand in the `/` menu. In the main chats of 14 days on the owner's PC (49 sessions; runs inside agents not counted) the user typed 5 of them: update, questions, recap, settings, setup. 11 ran neither by the user nor by Claude: assess, checkup, ci-failure, docs-check, extend, module-review, retro, reuse-first, skills, where, windows-shell. Nothing records that a skill ran.

## Spec values
1. **Eight stand in the menu**, each with a description that says what the user gets, at most 60 characters, no word of our own:

   | Command | Description starts with |
   |---|---|
   | `setup` | Set up trickster in this project |
   | `settings` | Change how trickster works for you |
   | `update` | Get the newest trickster |
   | `orchestrate` | Start or continue the work with agents |
   | `questions` | Answer what waits for you |
   | `recap` | See what is new and what it does for you |
   | `session-end` | Finish this session and leave a hand-off |
   | `hotfix` | Fix a live bug right now (only you can start it) |

   - The sentence for Claude ("Use when …") follows it in the same description.
   - Every other skill gets `user-invocable: false` (Claude Code's own field: out of the menu, Claude can still start it).
   - `skills` goes: its table is the menu now. "What can I do here?" is answered by `where`.
2. **Each hidden one says how it starts**, in the workflow map, with the four words of value 3 of `role-quality.md`:

   | How | Skills | What starts it |
   |---|---|---|
   | `step` | feature-build, ship-a-branch, pr-format, worktree, reuse-first, sync | the step's text, a hook or an agent's file names it |
   | `some` | ci-failure, codex, references, regroup, ux-research, windows-shell, assess, module-review | a condition that a command or hook sees and prints |
   | `due` | retro, docs-check | the `Due:` line (value 1 of `role-quality.md`) |
   | `request` | checkup, where, extend, project-cleanup | the user's plain words; the session start already shows the checkup's view, the daily upkeep already tidies |

   - `some` for the two that never ran gets a printed offer, once, never a start of its own:
     - `module-review`: at Line reached, `trickster story recap --next` prints `Offer: a review of scripts/story, 7 of 19 stories changed it`, for the one folder most stories since the last line changed, from 5 on.
     - `assess`: `trickster story spec-ready` prints `Offer: assess, two designs stand in Alternatives and this is costly to undo` on a risky story over 3 build items, unless the log has an assess.
   - A new skill without one of the four words turns the map's test red.
3. **A text never tells the user to type a hidden one.** Messages, hooks, skills, the README and the docs name only the eight; for the others they say the plain words ("ask me for a checkup").
4. **The loop closes.** A hook on the Skill tool writes one line a run (skill, day, by an agent or not; no text of the chat). `trickster doctor`'s note of value 3 of `role-quality.md` names skills too: `note: should run and did not in the last 30 days: … (due), … (step)`. Only `step` and `due`; nothing in a clone younger than 14 days.
5. **An existing install** changes with the update; nothing to do. The update says once: "The menu is shorter: 8 commands. Everything else still works when you ask for it in your own words."

Loop: the map's word opens it; a recorded run closes it; doctor's note shows one that never ran.

## Touches
`skills/*/SKILL.md` (heads), gone `skills/skills/`, `skills/where/SKILL.md`, new `scripts/hooks/skill-used.js`, `hooks/hooks.json`, `scripts/story/workflow-map-others.js`, `scripts/story/workflow-map-steps.js`, `scripts/checks/doctor.js`, `scripts/story/recap.js`, `scripts/story/spec-ready.js`, the messages that name a hidden command, `README.md`
Old tests: `test/unit/workflow-map.test.js` (update, the four words), `test/docs/phase4b-docs.test.js` (update, the list), `test/docs/assess-skill.test.js` (update, no row in the table)
Reuse: the map and its test, doctor's note, the due line of part E, the hook runner.

## Not included
- A project's own skills: their owner decides.
- Codex's own prompts.
- Renaming a command.

## Test plan
Journey short-menu (`test/docs/short-menu.test.js`):
  1. exactly the eight are without `user-invocable: false`; each description starts with its sentence
  2. no message, skill, rule or README line tells the user to type another `/` command of ours
Journey skill-used (`test/unit/skill-used.test.js`):
  3. a Skill call in the main chat and in an agent → one line each, no chat text; an unwritable file → the call goes on
  4. a `step` skill without a run in 30 days → in doctor's note; `some`, `request`, a young clone → not
  5. 5 of 9 stories changed one folder → the offer, once; 4 → none
Rule (`test/unit/workflow-map.test.js`): a skill without a word → red; `due` without a row → red

## Status
- 24-12: written after the user's yes; next: its critic, then the tests.
