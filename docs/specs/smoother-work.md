<!-- template: spec v4 -->
# Smoother work: refusals that help, numbers that are true (#1246)

Feature: smoother work
Goal: agents stop losing time on false and repeated refusals, and the numbers trickster shows are measured ones.
Concepts: problem false positive; design fail closed, circuit breaker; implementation command-position matching; code none known
Who: every agent run; the user who reads the recap, the retro and the dashboard.
Targets: none (no screen change).
Flow:
  1. An agent writes a note file that holds prose and a `$(…)` → it runs, no refusal.
  2. An agent is refused → one line says what to do instead.
  3. The same agent gets the same refusal again → a second line says: stop and report.
  4. The user reads a number → it was measured, else it is not shown.
Who can do what: unchanged; no refusal becomes an approval.
Created / changed: one small state file of seen refusals in the state folder.
Ends / cleanup: that file keeps the current session only.
Settings: none.
Notifications: none.
Reuse: `runnerIn` and `flat` (`git-flags-flat.js`); `runGates` (`shell-gates.js`); the once-per-session file of `known-errors.js`; `findingsOf` (`fact-lines.js`); `appendAgentRun` (`agent-runs.js`); `stageEntries` (`retro-lenses.js`).
Not included: red pull requests (see "Already done"); the known-error false alarm (not reproduced); looser guards for owner commands.
Open questions: none open; see "Open questions, decided".

## Use cases
- An agent wants to write a script or note and commit in one line → Spec value 1
- An agent wants to know what to do after a refusal → Spec value 3
- The user wants a stuck agent to report, not retry → Spec value 4
- The user wants true counts and times → Spec value 5

## User journeys
First and daily:
- 1. agent writes a file by heredoc 2. commits with `$(…)` → no refusal → test: write-and-commit
Failure and recovery: 1. a runner call is refused 2. same call again 3. the agent reports → test: second-block
Another person or machine: none: same as First and daily above
Leaving and off: none: no switch, a new session starts an empty memory

## Measured

Transcripts from 24-12 on, replayed through the gate of this checkout.

| What | Count |
|---|---|
| "reached through" refusals (`.git/trickster/causes` counted 260 earlier) | 270, all still refused today |
| From the substitution backstop (`git-flags-flat.js`), so no command was found calling a runner | 251 |
| Real runner calls with a trigger word | 19 |

| Backstop form (251) | Count | The "runner" was |
|---|---|---|
| Word inside a heredoc body | 168 | `.` 70, `start` 55, `env` 13, `source` 11, `find` 7, `bash` 6, other 6 |
| Word in the command text | 83 | `.` 39, `node` 23, `start` 9, `find` 4, `xargs` 4, other 4 |

- The 251 are false alarms by the per-command reading; they were not each read by hand. The backstop exists for lines that reading gets wrong.
- The 19 real calls: `node` 15 (the word stands in script text), `python` 1, `powershell` 1, `sh` 1, `xargs` 1 (`gh api` inside `sh -c`). Only their first lines were read.
- Prototype of value 1 and 2 (without value 2's last condition): 270 refusals become 117. With data files only: 216.
- The git-flags and setup tests in a scratch copy: values 1 and 2 with any file type fail the same 4 as the unchanged copy, no other. The file-type list itself was not run against them.
- A rule "every runner counts only at command position" broke the grammar test of `git-flags-nested.md`: rejected.

## Already done, not planned again

| Point | State in this checkout |
|---|---|
| `gh api …/actions/jobs/<id>/logs` refused | passes `shell-gates` and `fact-guard` |
| A plain `ls … \| grep …` refused | passes; the `$(…)` form is value 1 |
| Red pull requests | `first-check-green.md` shipped 24-12. Since then 18 of 50 answered runs were red, only 2 with all parts done: too few to plan from; read it again after 10 more |
| Sleep and inline-script refusals | the lines already say what to do (`shell-traps.js`); value 4 covers the repeats |

## Parts

| Part | One concern | Build items |
|---|---|---|
| A (safety gate, alone) | fewer false refusals in git-flags, better line | 1, 2, 3 |
| B (safety gate, alone) | second identical refusal | 4 |
| C | findings are read | 5 |
| D | only real agent runs are logged | 6 |
| E | recap, retro and check numbers | 7, 8, 9 |

- Each part ships alone, in one Codex or builder job; A and B also get the security-reviewer.
- Order: A, C, D, B, E.

## Spec values

1. In the substitution backstop, `.` is a runner only at command position. That is the start of a line, or after `; & | ( ) { }`, a newline or a backtick, past `then do else elif if while until !`, wrappers, `builtin`, `coproc`, assignments, `$x =`, options and redirects.
2. The backstop skips the body of a heredoc written to a file, only when all of these hold; any doubt keeps it:
   - Bash; the line is `cat > f <<'WORD'` or `cat <<'WORD' > f` (also `>>`, also after `&&` or `;`), with a quoted word and an exact end line.
   - Before the opener no quote is open, and there is no `$(`, backtick, `#` or `<<`.
   - `f` ends in `.md .txt .json .jsonl .yaml .yml .csv .log .patch .diff .js .mjs .cjs .ts .jsx .css .html .py`.
   - The line never runs `f` with a shell: not after `sh bash zsh source . cmd pwsh powershell`, and not as a command word.
3. The "reached through" refusal is one line naming the plain form:
   - interpreter: `git-flags: <runner> code holds "<word>": write it to a file with the Write tool, then run <runner> <file>`
   - other: `git-flags: "<word>" with <runner> on one line: run <word> as its own Bash call, or write the text with the Write tool`
   - A refusal by `fact-guard.js` that matched owner words ends: `If this is only text, write it with the Write or Edit tool`.
4. When an agent gets the same refusal line a second time in one session, the line is followed by `Second identical refusal: stop, do not try another way, report this line.` The call is refused as before.
5. A finding is also read as `file:line: text`, `file:line:column`, numbered (`1.`), or with the path in backticks or bold.
6. A stop with no agent type and no known entry writes no agent run. Readers skip old rows with role `unknown`, no seconds and no tokens.
7. The retro's lead time starts when the story of the pull request entered `doing`. A pull request without that time is not counted, and the number says of how many it comes.
8. The recap line reads `Right at the first full check: …`: checks before the last part was built are not counted, as `first-try.md` sets.
9. A check ends with `RED` or `GREEN` and, when red, every red test file, before any log. While it runs it says `running`.

## What stays refused (part A)

Replay these in the tests; each holds a `$(…)`, and each must be refused.

| # | Line |
|---|---|
| 1 | Every "Refused" line of `git-flags-nested.md`'s test plan, fix round 5 included |
| 2 | `sh -c 'git push'` in a heredoc written to `x.sh`, `x.ps1`, `Makefile` or `.git/hooks/pre-push` |
| 3 | The same body in `a.js`, then `sh a.js`, `source a.js`, `. a.js` or `./a.js` |
| 4 | Body fed to `bash`, `python -`, `node -`, or `cat <<'EOF' \| sh` |
| 5 | Unquoted `<<EOF` |
| 6 | The opener inside quotes, after `#`, or inside `$(…)`; the end word with a trailing space |
| 7 | `. x.sh` after `&&`, `then`, `{`, a `case` branch, inside `$(…)`; also written `"." x.sh` |
| 8 | A heredoc to `.trickster/approvals.json` (the plain target check, unchanged) |

Must pass, from real refusals:

| # | Line |
|---|---|
| P1 | `git grep -n x -- . ':!docs'` beside `$(date)` and the word `trickster` |
| P2 | `cat > s.js <<'EOF'` (prose with "start", `.`) `EOF`, then `trickster tests run <file>` and `git commit -m "$(…)"` |
| P3 | `cat > note.md <<'EOF'` with `git push` and backticks in the text |

Still refused after part A (about 117 of the 270): interpreter code holding a trigger word, and `start`, `find`, `env`, `xargs` words in command text. They cannot be told apart safely, so value 3 names the plain form.

## Numbers: causes found

| Number | Cause in today's code |
|---|---|
| Change requests "without a finding" (266 notes, 85 since 23-12) | `findingsOf` reads none of `a.js:98: x`, `1. a.js:3`, a path in backticks (run); seen in 2 CHANGES reports, the old notes were not traced |
| Agent runs without role or story (277 of 763 since 24-12) | all 277 have no time, no tokens, no story: not agent runs, probably the host's own helpers (not confirmed). `stopped()` logs a stop without `agent_type`. Of the 486 others, 10 have no story |
| Delivery time | `retro.js` asks `gh` for no commit time, so it counts from the pull request's opening |
| "Right at the first check" 100 % after five red runs | `first-try.js` skips runs with parts open; all five were such |
| A running check read as green | `check.js` prints one status line per lane, no last word and no file list |

## Touches

**Files and callers**

| File | Edit | Callers |
|---|---|---|
| `scripts/hooks/git-flags-flat.js` | values 1, 2 (the tool's shell is passed in) | `nesting` in `git-flags-nest.js` |
| `scripts/hooks/git-flags.js` (259 of 260 lines) | value 3, `message` only, no new lines | `shell-gates.js` |
| `scripts/hooks/fact-guard.js` | value 3 | its own `main` |
| `scripts/hooks/shell-gates.js` | value 4 (`runGates`) | `hooks/run.js`, pinned copy |
| `scripts/story/fact-lines.js` | value 5 | stop, hand-back, verdict, refact, Codex review |
| `scripts/lib/agent-runs.js` | value 6 | stop hook, dashboard, night status, doctor, learn |
| `scripts/story/retro.js`, `retro-lenses.js` | value 7 | retro |
| `scripts/story/first-try.js` | value 8 | recap, retro |
| `scripts/lanes/check.js`, `check-github.js` | value 9 | ship, merge |

**Gone or changed**: changed `git-flags … reached through …` message (A); changed `Right at the first check` (E).
**Old tests**: the tests that pin either text change with it; not listed one by one.
**Lanes**: not tried.
**Build items**: 9.
**In flight**: not tried for the story list; `gh pr list` showed no open pull request. #1314, #1315, #1318 and #1157 share no file planned here (not checked in their branches).

## Alternatives and non-goals

| Rejected | Why |
|---|---|
| Exempt every heredoc or quoted text | rejected in `safety-before-release.md`: a written-then-run script would pass |
| Command position for every runner | loses the grammar cases |
| Drop the backstop | five security rounds led to it |
| Block the tool after the second refusal | a message is enough; a hard stop can strand a run |

## Design probe
Uncovered: an agent that varies the command to get the same rule with another word → Not included: its line differs.
General form: one memory of seen refusals in `runGates`, so every shell gate gets value 4.
Wins: part A alone removes over half of these refusals; true role and story counts afterwards.
Cost: two security reviews; each refusal reads one small file.
Changeability: the extension list and the message are data in one place each.
Loop: a refusal opens it; the agent's report closes it; the retro's count of repeats shows if not.

## Rollout
No format change, no migration. The new state file is ignored by the pinned copy; removing it undoes value 4.

## Contract
- Changed: the two messages above; the recap line's words; the check's last lines.
- Kept: exit codes, every other refusal, the `runs.jsonl` row shape.

## Test plan
Journey write-and-commit (`test/install/git-flags-nested.test.js`):
  1. P1 to P3 → exit 0
  2. Refused: rows 1 to 8 → exit 2, the value 3 line

Journey second-block (`test/install/repeat-refusal.test.js`):
  1. Same agent, same refused call twice → second output has the stop line
  2. Another agent or session → no stop line
  3. Race: two hooks at once → the file stays readable
  4. State folder unwritable → the refusal is unchanged

Rules (unit tests): each finding form; a stop without agent type writes no row and old empty rows are skipped; lead time with and without a `doing` time; the recap words; a red check's last lines name every red file.

Test files: `test/install/git-flags-nested.test.js`, `test/install/repeat-refusal.test.js`, `test/story/story-fact-lines.test.js`, `test/lib/switch-part-d-log.test.js`, `test/story/first-try-line.test.js`

## Open questions, decided

Unattended: the recommended option was taken. The user may reverse any.

| Question | Taken | Other option |
|---|---|---|
| Skip written-file bodies, although a few lines refused today would pass? (a file of a listed type, holding a runner call, on a line with `$(…)`; the same line without `$(…)` passes today) | yes, value 2; the security-reviewer of part A decides if it holds | data files only: 54 fewer refusals instead of 153 |
| What is "identical"? | same agent, same refusal line | same command text: retries differ by a letter |
| Does the second refusal also stop the tool? | no, message only | stop the agent's turn |
| Lead time start | the story entering `doing` | the first commit, one more GitHub call per pull request |
| First-check number with parts open | keep the measure, name it truly | count any red run of a branch |
| Runs without a story | shown as they are | refuse a run without one |

## Status
- Written unattended from measurements; no critic read yet. Next: `trickster:spec-reviewer`, then tests first for part A.
