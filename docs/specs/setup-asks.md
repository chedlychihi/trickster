<!-- template: spec v4 -->
# Setup asks how trickster should work (#1211)

Feature: setup asks one question with three ready sets, then up to four short topics; callable at any time.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: an agent that writes settings, an answer that loosens a gate, half of the answers written, a false "in effect".
Goal: a new user knows how trickster works for them and changed what they wanted, without reading a settings list.
Who: every user, on their own clone; a teammate too. Notifications: none. Settings: no new key; all of them, asked or silent: `setup-asks-data.md`.
Reuse: the clone layer of `scripts/lib/settings.js`, its permission prompt and agent refusal, `setProfile`, `details`, skill `setup`.
Not included: team values (a pull request); a Settings page (#930); owner switches; new settings; sets of one's own.

**One sentence on sets and profiles**: a ready set is no mode of its own; it picks this clone's work profile (`normal` or `turbo`) and fills in its values, and afterwards only the profile and its settings exist.

## Use cases
- Sets trickster up and wants a good start in one answer → Spec value 1
- Wants to know what each set changes → Spec value 2
- Wants to adjust one thing only → Spec value 3
- Wants to see the changes before they are written → Spec value 4
- Wants to be sure they took effect → Spec value 5
- Changes their mind weeks later, in plain words → Spec value 6
- Joins a project somebody else set up → Spec value 6
- Wants fewer checks than the project asks for → Not included

## User journeys
First and daily:
- 1. The user picks Fast, ticks no topic 2. sees three changes, allows once 3. reads that they are in effect. → test: ready-sets
- 1. The user ticks "Messages and clean-up" 2. answers four questions 3. only what differs is written. → test: ready-sets
Failure and recovery:
- 1. The user declines the permission prompt 2. nothing changed, setup goes on and says so. → test: ready-sets
- 1. The settings file is broken 2. nothing is written, the message names the way out. → test: ready-sets
Another person or machine:
- 1. A teammate answers Careful 2. no other clone and no file of the branch changes. → test: ready-sets
- 1. An agent runs the command 2. refused, nothing written. → test: ready-sets
Leaving and off:
- 1. The user picks Balanced 2. their own values for these questions are gone, the project's count again. → test: ready-sets

## Spec values
1. **The first question** (question tool, one choice). It replaces "Speed or safety first?" in setup step 2.

   > **How should trickster work for you?** Only this clone changes. You can change it at any time.

   | Option | Line under it |
   |---|---|
   | Balanced (Recommended) | Two builders side by side. Stops at 85% of your weekly Claude limit. This is how the project is set up. |
   | Careful | One builder. Every spec gets extra readers, more tests run before a hand-over. Slower, safer. |
   | Fast | Three builders. Stops at 95% of your weekly limit. Same tests and reviews, your limit is used up sooner. |

   - Then **"Want to adjust something?"** (tick any, or none): Pace and night runs; Control; Agents and cost; Messages and clean-up. None ticked: go to value 4.
   - The check profile is still proposed after it: live and Careful `strict`, else `standard`. `quick` has no review: only a user who names it gets it.
2. **What each set changes.** "Project" means: no value of your own, so the committed config counts, else the shipped default.

   | Setting | Careful | Balanced | Fast |
   |---|---|---|---|
   | Work profile | `normal` | `normal` | `turbo` |
   | Builders at once / stories under way | 1 / 3 | project (2 / 6) | project (3 / 8) |
   | Weekly stop | 75% | project (85%) | 95% |
   | Extra readers of a spec | always | project (offered) | project |
   | Short way for small text changes | off | project (150 lines) | project |
   | Builder's own test run (GitHub projects) | all touched lanes | project (new tests) | project |
   | Better versions offered for one screen | project (3) | project | 1 |
   | After a merge | the GitHub branch stays | project (all removed) | project |

   - Balanced equals today's defaults in full. It writes only the profile `normal`: also the sign that the user was asked.
   - All other questions: project. A set clears the user's own values for them; values outside the questions stay.
3. **The four topics**, one round each. The set's value comes first, "(Recommended)"; later the present one says "(now)".

   | Id | Question | Options (id: label) |
   |---|---|---|
   | | **Pace and night runs** | |
   | `pace` | How much may run at the same time? | `one`: one builder, 3 stories · `few`: 2 builders, 6 stories · `many`: 3 builders, 8 stories |
   | `stop` | At which share of your weekly Claude limit does no new work start? | `75` · `85` · `95` percent |
   | `heavy` | How many big test runs may this PC do at once? | `1`: the PC stays quick · `2` · `4`: for a strong PC |
   | | **Control** | |
   | `refine` | Should extra readers check a spec before it is built? | `ask`: offered when the work is big · `always`: every time, costs some minutes |
   | `small` | May a small text change skip the job card and go straight to one reader? | `yes`: up to 150 lines · `no`: every change takes the full way |
   | `looks` | How many better versions of a screen should you be offered? (only with a UI) | `1` · `3` · `5` |
   | | **Agents and cost** | |
   | `build` | Which model writes tests and code? | `sonnet`: good and quick · `opus`: stronger on hard work, uses your limit faster |
   | `review` | Which model reads the finished code? | `sonnet` · `opus`: finds more, uses your limit faster |
   | `check` | What does a builder test before it hands over? (only with GitHub checks) | `new`: its new tests, GitHub runs the rest · `touched`: all lanes it touched, slower |
   | `where` | Where do those bigger runs happen? (only with GitHub checks) | `pc`: here · `github`: 3 to 8 minutes, private projects may pay for them |
   | | **Messages and clean-up** | |
   | `lines` | How long may a message to you be? | `3` · `6` · `12` lines |
   | `recap` | Do you want a summary of what is new after a night or a batch? | `auto`: yes · `ask`: only when you ask |
   | `cleanup` | What goes away after a merge? | `on`: the folder and both branches · `local`: the GitHub branch stays · `off`: nothing |
   | `waits` | After how long should a story on hold be asked about again? | `7` · `14` days · `0`: never |

   - The option equal to the project's value is never written: it removes the user's own, so a later project change reaches them. A project value that fits no option is added: "The project's value: <value>".
   - **Safety**: for `refine`, `small` and `check` an option looser than the project's value is not offered. No question touches protected branches, tests-first, reviews, the secret scan or the spec checks.
   - After the pace round, one text, no question: `Only you can type these, at any time: "auto merge on" (approved work merges by itself), "night run until 08:00".`
4. **Show, then one permission.** `trickster settings --ready [<set>] [<id>=<option> …]` writes nothing and prints the set or "your own mix", then one line for each change:
   ```
   now: Balanced. After this: Fast, with 1 change
   builders / stories: 2 / 6 -> 3 / 8 (work profile turbo)
   weekly stop: 85% -> 95%
   better versions of a screen: 3 -> 1
   message length: 6 -> 12 lines
   10 answers stay as they are
   ```
   - The conversation shows these lines, then runs the same words with `trickster set --ready …`. Claude Code's permission prompt is the yes, one for all answers. Declined: nothing is written.
   - Without a set name only the named answers change. `--json` gives the questions with present and recommended values: the skill asks from it and keeps no copy.
   - An unknown set, id or option is refused with the valid ones. A subagent is refused as for `trickster set` today.
   - `settings --ready` also answers before git and the config exist: with the shipped defaults.
5. **Written at once, then read back.** All answers are checked, written in one step under the lock, then the profile.
   - `pace`, `check` and `where` go to the set's profile (no set: the present one); the others to `light`, `normal` and `turbo`, so a later `trickster work light` keeps them. `night` is left alone. `stop` and `heavy` belong to no profile.
   - Then the file is read again and each value is compared as its reader sees it: `in effect: 3 of 3`. Else exit 1 and `not in effect: checks on GitHub: this project's checks run on the PC`.
   - Profile write failed: `settings written, work profile not: run it again`; the second run completes it.
   - No restart needed. An agent at work keeps what it started with.
   - The session-start list of own values joins the same value of three profiles in one line: `work.profiles.{light,normal,turbo}.messageLines 12 (clone; team 6)`.
6. **Where it is asked, and later.**
   - Setup: the set in step 2, topics and writing after step 8, as the values live in the git folder. No git: one line says it was skipped and how to do it later.
   - Teammate path: the same questions, in place of "`trickster profile <name>`" alone. Running setup again: not asked, one line shows the present set.
   - Later: "/trickster:setup how", or plain words ("make trickster faster", "shorter messages"): straight to the topic, else the first question. A single wish is one answer, not a round.
   - The setup skill's description changes "in this repository" to "or how it works": 3 characters shorter, no new skill.
   - `trickster doctor --setup` prints `ok   works as: Fast, with 1 change`, or `ok   works as: Balanced (you were never asked: /trickster:setup how)`. The sign is an unset work profile.

## Touches
**Files and callers**: `scripts/settings/cli.js`, `scripts/lib/{settings,main-checkout}.js`, `scripts/checks/setup.js`. New: `scripts/settings/ready.js` (sets, questions, print, compare), loaded only by these commands.
**Texts**: `skills/setup/SKILL.md` (steps 2 and 8, Teammate, Running it again), `skills/setup/reference.md` (new section), `skills/skills/SKILL.md` (one row), `README.md` (one line).
**Room**: `SKILL.md` has 4 lines and 400 bytes left: pointers only, the rest goes to `reference.md` (2.4 KB free).
**Gone or changed**: `Speed or safety first?` (B), `trickster settings` list at session start for equal values (A), the setup skill's `description` (B), `doctor --setup` output (B)
**Old tests**: 7 files, all `keep`; the table stands in `setup-asks-data.md`. Searched in `test/`: none calls something that goes.
**Lanes**: lib, install, unit, docs. **Build items**: 7. **Route**: risky for A (writes the guarded settings file); B normal.
**In flight**: #1213 also spends description characters. #1208 adds `wideRun`: it joins the silent list.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The sets, shown, written and read back | 4 |
| B | Setup asks, and later on request | 3 |

- A: table, print, write with read-back, joined line. B: setup steps; other texts; `doctor --setup` line.

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| 1, 2: sets fill in a work profile | set = profile (Careful = `light`): `light` only warns about specs, so looser | new profiles: a second system | defaults nobody is told about |
| 3: 14 questions, texts in one code table | print `trickster settings`: over 100 rows | texts in the skill: over its size, drift | the user edits keys |
| 4: one command for all answers | one `trickster set` each: up to 30 prompts | an answers file: the prompt hides the values | write without a yes: any agent could |
| 5: other answers go to three profiles | the set's profile only: lost on `work light` | an "all profiles" layer: new format | asked again per profile |
| 5: read the file again | trust the write: hides a dead value | a later check: too late | found by accident |
| 6: the setup skill with a word | a line in `orchestrate`: too long already | a new skill: no description room | asked once, never again |

## Design probe
Uncovered: A set clears a value the user once set by hand for one of these questions → the change list shows it first.
General form: A question is one row: words, options, keys. A set is one column. New ones are rows.
Wins: One answer in place of defaults nobody was told about.
Loop: setup opens it, the read-back closes it; never asked shows in `doctor --setup`, a new unsorted setting in a test.
Cost: Three taps at least, seven at most. No agent, no network, one small file read at the end.
Changeability: Texts, options and set values stand in one table; removing a question is removing its row.

## Rollout
- Existing clones: nothing changes; the recap and `doctor --setup` name `/trickster:setup how`.
- No format step: existing keys only. Undo: Balanced, or a revert.
- Before the friends release (#451).

## Contract
- New: `settings --ready [<set>] [<id>=<option> …] [--json]` (reads), `set --ready …` (writes, asks), `/trickster:setup how`.
- Changed: setup's questions; the joined line at session start; one more line in `doctor --setup`.
- Unchanged: `trickster set <key> <value>`, `work`, `profile`, `switch`, every gate, the committed config.

## Test plan
Journey ready-sets (`test/lib/ready-sets.test.js`, folders with spaces and non-ASCII letters):
  1. Fast from a fresh clone → the printed changes equal the written ones; a new process and a second worktree read them; `git status` stays clean.
  2. Balanced after Fast → the project's values, `normal` set; a hand-set value outside the questions stays.
  3. `lines=12` without a set → only that changes, in three profiles; `trickster work light` still reads 12; `night` reads 6.
  4. Team config with other values → the option equal to it is not written; a later team change reaches the clone.
  5. One wrong option among five → refused with the valid ones, nothing written. A subagent → refused, nothing written.
  6. Broken settings file → nothing written, profile untouched. A failed profile write → said; a second run completes it.
  7. `where=github` in a project without GitHub checks → "not in effect" with the reason, exit 1.
  8. Two writes at once → valid file, each complete.
Journey setup-asks (`test/install/setup-asks.test.js`):
  1. `settings --ready --json` in an empty folder → all questions with the shipped values; at most 4 questions a topic, at most 4 options each.
  2. `doctor --setup` → never asked, a set, a set with changes, own mix.
  3. The skill asks from `--json`, names `how`; the old question is gone; the description did not grow.
Rules (`test/unit/ready-sets-rules.test.js`): Balanced writes only the profile; no option of `refine`, `small`, `check` is looser than any project value; no question writes `specReady`, `specCases`, `staleSpecs`, `rounds` or a switch; every key of the registry is asked or in the test's silent list with a reason; every asked key has a reader; the joined line.
Test files: `test/lib/ready-sets.test.js`, `test/install/setup-asks.test.js`, `test/unit/ready-sets-rules.test.js`

## Critique

## Status
- 23-12: drafted from the user's answers. Next: a critic, then the Q&A.
