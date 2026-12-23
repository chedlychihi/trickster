<!-- template: spec v4 -->
# Setup asks how trickster should work (#1211)

Feature: setup asks one question with three ready sets, then up to four short topics; callable at any time.
Targets: none (no screen change).
Threat model: a sloppy agent, never a hostile one. Bug classes: an agent that writes settings, an answer that loosens a gate, half of the answers written, a false "in effect".
Goal: a new user knows how trickster works for them and changed what they wanted, without reading a settings list.
Who: every user, on their own clone; a teammate too. Notifications: none. Settings: no new key; all of them, asked or silent: `setup-asks-data.md`.
Reuse: the clone layer of `scripts/lib/settings.js`, its permission prompt and agent refusal (`requireOwner`), `setProfile`, skill `setup`. Rules for the builder: `setup-asks-data.md`.
Not included: team values (a pull request); a Settings page (#930); owner switches; new settings; sets of one's own; removing the five dead settings (the config change right after #1192).

**One sentence on sets and profiles**: a ready set is no mode of its own; it picks this clone's work profile and fills in its values, and afterwards only the profile and its settings exist.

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
- 1. The user picks Fast, ticks no topic 2. sees the changes, allows once 3. reads which are in effect. → test: ready-sets
- 1. The user ticks "Messages and clean-up" 2. answers three questions 3. only what differs is written. → test: ready-sets
Failure and recovery:
- 1. The user declines the permission prompt 2. nothing changed, setup goes on and says so. → test: ready-sets
- 1. The settings file is broken 2. nothing is written, the message names the way out. → test: ready-sets
Another person or machine:
- 1. A teammate answers Careful 2. no other clone and no file of the branch changes. → test: ready-sets
- 1. An agent runs the command 2. refused, nothing written. → test: ready-sets
Leaving and off:
- 1. The user picks Balanced 2. their own values for these questions and their own profile are gone, the project's count again. → test: ready-sets

## Spec values
1. **The first question** (question tool, one choice). It replaces "Speed or safety first?" in setup step 2. The numbers are the project's own, filled in; here the shipped ones:

   > **How should trickster work for you?** Only this copy of the project changes. You can change it at any time.

   | Option | Line under it |
   |---|---|
   | Balanced (Recommended) | The way this project is set up: 2 jobs side by side, no new work after 85% of your weekly Claude limit. |
   | Careful | One job at a time, no new work after 75%. A second agent checks every plan before anything is built. Slower. |
   | Fast | Three jobs side by side; for a strong PC and a large Claude plan. Offers one better version of a screen, not three. Same tests and reviews. |

   - Then **"Want to adjust something?"** (tick any, or none): Pace and night runs; Control; Agents and cost; Messages and clean-up. None ticked: go to value 4.
   - The check profile is still proposed after it: live and Careful `strict`, else `standard`. `quick` has no review: only a user who names it gets it.
2. **What each set changes.** "Project": no value of your own.

   | Setting | Careful | Balanced | Fast |
   |---|---|---|---|
   | Work profile | `normal` | project | `turbo` |
   | Builders at once / stories under way | 1 / 3 | project | project (3 / 8) |
   | Weekly stop | 75%, or the project's if lower | project (85%) | project |
   | A second agent checks a plan | always | project (offered on big work) | project |
   | Short way for small text changes | off | project (150 lines) | project |
   | Better versions offered for one screen | project (3) | project | 1 |

   - Balanced takes the user's own profile and own values for these questions away; it is the project's setup, also after the project changes it.
   - A set first clears its questions in `light`, `normal` and `turbo`, so nothing of an earlier set stays behind. Values outside the questions stay.
3. **The four topics**, one round each. The set's value comes first, "(Recommended)"; later the present one says "(now)".

   | Id | Question | Options (id: label) |
   |---|---|---|
   | | **Pace and night runs** | |
   | `pace` | How many jobs may run at the same time? | `one` · `few`: two · `many`: three, for a strong PC |
   | `stop` | After which share of your weekly Claude limit should no new work start? | `75` · `85` · `95` percent |
   | | **Control** | |
   | `refine` | Should a second agent check each plan before anything is built? It costs some minutes and some of your limit. | `ask`: offered when the work is big · `always` |
   | `looks` | How many better versions of a screen should you be offered? (only with a UI) | `1` · `3` · `5` |
   | | **Agents and cost** | |
   | `build` | Which model writes the code and its tests? | `sonnet`: good and quick · `opus`: stronger on hard work, uses your limit faster |
   | `review` | Which model reads the finished code? | `sonnet` · `opus`: finds more, uses your limit faster |
   | | **Messages and clean-up** | |
   | `lines` | How long may a message to you be? | `3` · `6` · `12` lines |
   | `recap` | Do you want a summary of what is new after a night or a batch of work? | `auto`: yes · `ask`: only when you ask |
   | `cleanup` | What goes away once a change is merged? | `on`: its folder and both branches · `local`: the branch on GitHub stays · `off`: nothing |

   - The option equal to the project's value is never written: it removes the user's own, so a later project change reaches them. A project value that fits no option is added: "The project's value: <value>".
   - **Never looser than the project**: a set and a topic write the stricter of the two for `refine`, the short way and Careful's `stop`; a looser option is not offered. A project that tightens later: `doctor --setup` names each own value that is now looser.
   - No question touches protected branches, tests-first, reviews, the secret scan or the spec checks.
   - After the pace round, one text, no question: `Only you can type these, at any time: "auto merge on" (approved work merges by itself), "night run until 08:00".`
4. **Show, then one permission.** `trickster settings --ready [<set>] [<id>=<option> …]` writes nothing and prints one line for each change:
   ```
   After this: Fast, with your own message length
   jobs at once / stories: 2 / 6 -> 3 / 8 (work profile turbo)
   better versions of a screen: 3 -> 1
   message length: 6 -> 12 lines
   6 answers stay as they are
   ```
   - The conversation shows these lines, then runs the same words with `trickster set --ready …`. Claude Code's permission prompt is the yes, one for all answers. Declined: nothing is written.
   - Without a set name only the named answers change. `--json` gives the questions with present and recommended values: the skill asks from it and keeps no copy.
   - An unknown set, id or option is refused with the valid ones. The command calls `requireOwner` itself: a subagent is refused.
   - `settings --ready` also answers before git and the config exist: with the shipped defaults.
5. **Written at once, then read back.** All answers are checked, written in one step under the lock, then the profile. A topic answer goes to `light`, `normal` and `turbo`; `pace` only to the profile in use; `night` is left alone.
   - Each value is then read the way its reader reads it, stories through `storyCap` (a project cap in `stories.caps.inFlight` counts). A script enforces it: `in effect`. Claude follows it as a rule (`stop`, `lines`, `refine`): `saved; Claude follows it`. Never "in effect" for those.
   - Not what was asked: exit 1 and `not in effect: stories: this project allows 8`.
   - Profile write failed: `settings written, work profile not: run it again`; the second run completes it.
   - No restart needed. An agent at work keeps what it started with.
6. **Where it is asked, and later.**
   - Setup: the set in step 2, topics and writing after step 8, as the values live in the git folder. No git: one line says it was skipped and how to do it later.
   - Teammate path: the same questions. Running setup again: not asked, one line shows the present profile.
   - Later: "/trickster:setup how", or plain words ("make trickster faster", "shorter messages"): straight to the topic, else the first question. A single wish is one answer, not a round.
   - The setup skill's description changes "in this repository" to "or how it works": 3 characters shorter, no new skill. Skill `feature-build` says what `refine: always` does: the second reader on every plan, without asking.
   - `trickster doctor --setup` prints `ok   works as: turbo, 2 values of your own (change it: /trickster:setup how)`; `trickster work <profile>` prints the same line.

## Touches
**Files and callers**: `scripts/settings/cli.js`, `scripts/lib/{settings,main-checkout,workflow-mode}.js`, `scripts/checks/setup.js`, `scripts/work/cli.js`. New: `scripts/settings/ready.js` (sets, questions, print, compare), loaded only by these commands.
**Texts**: `skills/setup/SKILL.md` (steps 2 and 8, Teammate, Running it again), `skills/setup/reference.md` (new section), `skills/feature-build/SKILL.md`, `README.md` (one line).
**Last step**, after refuse early and the question round are merged: the help line of the command file, one row of the skills table.
**Room**: `skills/setup/SKILL.md` has 4 lines and 400 bytes left: pointers only, the rest goes to `reference.md` (2.4 KB free).
**Gone or changed**: `Speed or safety first?` (B), the setup skill's `description` (B), `doctor --setup` output (B)
**Old tests**: 7 files, all `keep`; the table stands in `setup-asks-data.md`. Searched in `test/`: none calls something that goes.
**Lanes**: lib, install, unit, docs. **Build items**: 5. **Route**: risky for A (writes the guarded settings file); B normal.
**In flight**: #1212 changes the same skill description: the later one takes both. #1213 also spends description characters.

## Parts
| Part | One concern | Build items |
|---|---|---|
| A | The sets, shown, written and read back | 3 |
| B | Setup asks, and later on request | 2 |

- A: the table with print; write with read-back; the never-looser rule. B: setup steps with texts; the "works as" line.

## Alternatives and non-goals

| Taken | Tune what exists | Another way | Drop it |
|---|---|---|---|
| Sets fill in a work profile | set = profile (Careful = `light`): `light` only warns about specs, so looser | new profiles: a second system | defaults nobody is told about |
| 9 questions, texts in one code table | 14: five need trickster words or do nothing | sets only: the user asked for topics | the user edits keys |
| One command for all answers | one `trickster set` each: many prompts | an answers file: the prompt hides the values | write without a yes: any agent could |
| Fast keeps the project's stop | 95%: little left for the user's other work | a question about the plan size | Fast = Balanced |
| Say what enforces a value | "in effect" for all: untrue for three | a script that stops at the limit: a story of its own | found by accident |
| The setup skill with a word | a line in `orchestrate`: too long already | a new skill: no description room | asked once, never again |

## Design probe
Relies on it: Yes: every session reads these values; a broken file falls back to the project's as today.
Uncovered: A set clears a value the user once set by hand for one of these questions → the change list shows it first.
General form: A question is one row: words, options, keys. A set is one column. New ones are rows.
Wins: One answer in place of defaults nobody was told about.
Loop: setup opens it, the read-back closes it; a looser own value shows in `doctor --setup`, a new unsorted setting in a test.
Cost: Three taps at least, seven at most. No agent, no network, one small file read at the end.
Changeability: Texts, options and set values stand in one table; removing a question is removing its row.

## Rollout
- Existing clones: nothing changes; the recap and `doctor --setup` name `/trickster:setup how`.
- No format step: existing keys only. Undo: Balanced, or a revert.
- Before the friends release (#451).

## Contract
- New: `settings --ready [<set>] [<id>=<option> …] [--json]` (reads), `set --ready …` (writes, asks), `/trickster:setup how`.
- Changed: setup's questions; one more line in `doctor --setup` and `work <profile>`.
- Unchanged: `trickster set <key> <value>`, `profile`, `switch`, every gate, the committed config.

## Test plan
Journey ready-sets (`test/lib/ready-sets.test.js`, folders with spaces and non-ASCII letters):
  1. Fast from a fresh clone → the printed changes equal the written ones; a new process and a second worktree read them; `git status` stays clean.
  2. Careful, then Fast, then `trickster work normal` → the project's builders, nothing of Careful left. Balanced after Fast → own profile gone; a hand-set value outside the questions stays.
  3. `lines=12` without a set → only that changes, in three profiles; `trickster work light` still reads 12; `night` reads 6.
  4. A project with a stop of 60 and `refinement: always` → Careful loosens neither; a later stricter project value → `doctor --setup` names the own one.
  5. One wrong option among five → refused with the valid ones, nothing written. A subagent → refused, nothing written.
  6. Broken settings file → nothing written, profile untouched. A failed profile write → said; a second run completes it.
  7. `stories.caps.inFlight: 8` and `pace=few` → "not in effect" with the reason, exit 1. `stop` → "saved; Claude follows it".
  8. Two writes at once → valid file, each complete.
Journey setup-asks (`test/install/setup-asks.test.js`):
  1. `settings --ready --json` in an empty folder → all questions with the shipped values; in a project with 3 builders → that number in the line of Balanced.
  2. `doctor --setup` → the profile and the number of own values.
  3. The skill asks from `--json`, names `how`; the old question is gone; the description did not grow.
Rules (`test/unit/ready-sets-rules.test.js`): no set and no option is looser than any project value; no question writes `specReady`, `specCases`, `staleSpecs`, `rounds` or a switch; every key of the registry is asked or in the test's silent list with a reason; every asked key names its reader.
Test files: `test/lib/ready-sets.test.js`, `test/install/setup-asks.test.js`, `test/unit/ready-sets-rules.test.js`

## Critique
Critic: spec-reviewer 23-12 at 8044195d, 8 findings, all taken
- 1: no set is looser than the project, now or later
- 2: Balanced takes the own profile away; the project's numbers stand in the question
- 3: a set clears its questions in all three profiles first
- 4: "in effect" only where a script enforces it; stories read through the cap
- 5: 9 questions instead of 14
- 6: Fast names the strong PC and the large plan, and keeps the project's stop (the user's answer)
- 7: 5 build items; the exact set name and the joined line are gone
- 8: the dead settings corrected; removed after #1192 (the user's answer)
Owner: agreed 23-12, values 2a4cf270, main ae7293d90

## Status
- 23-12: critic and the user's answers done. Built after #1192 is merged.
- 23-12: tests first: the commit "Tests first: setup asks how trickster should work (failing)".
