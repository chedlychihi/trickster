<!-- template: spec -->
# A short menu, and skills that start by themselves

Belongs to `../features/how-trickster-learns.md`, part H. The concept: **progressive disclosure** (show what someone needs now, the rest works in the background).

The user, 24-12: "other users type /trickster: and see a lot of commands like checkup, assess … but some of them were meant to be part of the workflow, auto triggered (not only by command, which are unfamiliar to other users)". To the play-back (7 visible, a real trigger for each hidden one or it goes, the health check names one that never starts for two weeks): "Yes, before release".

## Today
- All 29 skills stand in the `/` menu. In 14 days on the owner's PC the user typed 5 of them: update, questions, recap, settings, setup.
- Never started, not in the chat nor inside an agent (Skill calls, 14 days): assess, checkup, docs-check, extend, module-review, retro, skills, where, windows-shell.

## Spec values
1. **Eight stay in the menu**: the seven of the play-back and `hotfix`, which only the user can start.

   | Command | First sentence of its description |
   |---|---|
   | `setup` | Set up trickster in this project. |
   | `settings` | Change how trickster works for you. |
   | `update` | Get the newest trickster. |
   | `orchestrate` | Start or continue the work with agents. |
   | `questions` | Answer what waits for you. |
   | `recap` | See what is new and what it does for you. |
   | `session-end` | Finish this session and leave a hand-off. |
   | `hotfix` | Fix a live bug right now. |

   - The first sentence has at most 60 characters. "Use when …" for Claude follows it; `hotfix` has none, Claude never sees its description.
   - Every other skill gets `user-invocable: false` (Claude Code's own field: out of the menu, Claude can still start it).
2. **Three skills go.**
   - `skills`: its table is the menu now; "what can I do here?" is answered by `where`.
   - `module-review`: its three steps (map, prove, rank) become the one-sided form of `assess`; agent `module-reviewer` follows skill `assess`.
   - `windows-shell`: its lines that rule `agent-traps` lacks move there; `ship-a-branch`, `worktree` and `scripts/hooks/no-python.js` name the rule.
3. **Each hidden one says how it starts**, in the workflow map, with the four words of value 3 of `../features/how-trickster-learns.md`:

   | How | Skills | What starts it |
   |---|---|---|
   | `step` | feature-build, ship-a-branch, pr-format, worktree, reuse-first, sync | the step's text, a hook or an agent's file names it |
   | `some` | ci-failure, codex, references, regroup, ux-research | a condition named in the text of the step where it occurs, in a printed line or in an agent's report |
   | `due` | retro, docs-check | the `Due:` line (value 1 of `../features/how-trickster-learns.md`) |
   | `request` | assess, checkup, where, extend, project-cleanup | the user's plain words; the session start already shows the checkup's view, the daily upkeep already tidies |

   - The map names the file that starts a `step` or `some` skill; the test checks that this file names the skill. The skill's own file does not count. A new skill without a word is red.
   - The moment of `assess`: the weekly retro may propose `assess <folder>` as one of its five proposals, with the number that shows why. No other offer is printed.
4. **A text never tells the user to type a hidden one.** They say the plain words ("ask me for a checkup"). Today `scripts/hooks/guided-collab.js`, `scripts/hooks/welcome.js`, `scripts/install/setup.js`, `README.md`, `skills/where/SKILL.md` and the descriptions of checkup, where, sync and extend do.
5. **The loop closes.** The hook that already runs after every tool call (`agents-status story-state`) writes one line when the tool is `Skill` and the skill is ours: day, skill, by an agent or not. No text of the chat, no new hook.
   - `trickster doctor`'s note of value 3 of `../features/how-trickster-learns.md` names `step` skills too: `note: should run and did not in the last 14 days: …`. Only when this record is at least 14 days old and a story shipped in those days; `feature-build` only when a feature did.
   - `due` skills are not named twice: the note already covers their roles.
6. **An existing install** changes with the update. Its output says once: "The menu is shorter: 8 commands. The others no longer run when typed with /; ask in your own words, for example: give me a checkup."

Loop: the map's word opens it; a recorded run closes it; doctor's note shows one that never ran.

## Touches
the heads of all skills, gone `skills/skills/`, `skills/module-review/`, `skills/windows-shell/`; `skills/assess/SKILL.md`, `skills/retro/SKILL.md`, `skills/orchestrate/notice.md`, `agents/module-reviewer.md`, `rules/agent-traps.md`; the files of value 4; `scripts/hooks/no-python.js`, scripts/hooks/agents-status.js, `scripts/story/workflow-map-others.js`, `scripts/story/workflow-map-steps.js`, scripts/checks/doctor.js, `scripts/install/update.js`
Old tests, all update: test/unit/workflow-map.test.js (the words; the menu is read from the field, not from "types /name"), test/docs/phase4b-docs.test.js (the list; the eight start with their sentence), test/docs/phase4b-docs-targets.test.js (its list), `test/docs/switch-part-f.test.js` (`module-review`), `test/docs/assess-skill.test.js`
Reuse: the map and its test, doctor's note, the due line of part E, the hook after every call.

## Not included
- A project's own skills: their owner decides.
- A review offered after big changes: "the folder most stories changed" is the same docs folder in 126 of 126 merges; it says nothing.
- Renaming a command.

## Test plan
Journey short-menu (`test/docs/short-menu.test.js`):
  1. exactly the eight are without `user-invocable: false`; each description starts with its sentence, `Use when` follows except for `hotfix`
  2. no message, skill, rule or README line tells the user to type another `/` command of ours, or names one of the three that went
Journey skill-used (`test/unit/skill-used.test.js`):
  3. a Skill call in the chat and in an agent → one line each, no chat text; a file that cannot be written → the call goes on
  4. a `step` skill without a run → in doctor's note; a young record, nothing shipped, `some`, `request` → not
Rule (`test/unit/workflow-map.test.js`): a skill without a word → red; a named file that does not name the skill → red
First real run, before the release: the menu in the desktop app and in a terminal, and Claude starts one hidden skill.

## Status
- 24-12: written after the user's yes. Critic at 845b574f, 7 findings, all taken: 1 the two offers go, `module-review` joins `assess`; 2 no new hook, the note waits for 14 days of record; 3 14 days instead of 30; 4 `some` says what really starts it, `windows-shell` goes; 5 a typed hidden command stops, the texts that name one; 6 the old tests; 7 the counts. Next: tests.
- 24-12: tests first of part H (failing); next: the build.
