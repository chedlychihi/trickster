# batch (read from the skill's steps)

## Merging

- Merge a green, approved PR yourself with `trickster merge <pr> --auto`: it merges only when the owner's autoMerge switch is on
  (`trickster switch`), and a risky PR only in a night run (the nightRun switch; it lapses by itself at its clock time and starts no Away) or, never in Away, with the owner's riskyMerge switch ("risky merge on").
  A refused or risky PR stays open and your reply says "ready, waits for you". Never run a plain merge without the owner's yes.
- Merge approved PRs as a train (`trickster merge --train --auto`: one gate run, merged in order, a red train split in halves).
  With the autoMerge switch on, start one when 2 or more PRs are ready, or one has waited `merge.trainWaitMinutes` (default 15);
  without it, say one line "N PRs ready: trickster merge --train". Away merges as `work.awayMerge` allows (`modes.md`), never a `ship-blocker` or `hotfix` story's PR: it is built and reviewed, and its merge waits under Needs you. Agents never start a train.
- The PR without shared code first; work held for a merge (file moves, shared refactors) starts once nothing open uses
  those files.

## Improvements

During a batch, note what the runs show: a slow step, a fix made twice, a flaky test, an agent far over its time, a
manual step the user keeps doing, a rule an agent missed. When the line is reached: up to 3, each with its evidence, as
ideas offered with the next stretch. New tooling only for a failure seen twice. Before this list, run
learn as in skill `session-end` (step 6, agent `trickster:prompt-reader`): its ideas count in the same 3 and show in the same line.
Then run `trickster story lessons`: each repeated refusal it lists counts in the same 3, the most frequent first among them, with
its count as evidence and its fix chosen as in rule `playbook-loop`. Unattended, they go to the return report with the other ideas.

## During the batch

- `Points due on #<id>` (`story orchestrate`, two stories a day): a job like any other (`list.md`, "Old points").
- The main chat stays open for new ideas: never dropped; an idea or wish first gets its Q&A
  (`idea.md`).
- Taste: the user picks other than the recommended, or says "change something": a dated line in `docs/rules/taste.md`.

- At about 70% of the stretch done, draft the next as one proposal (specs, critique, one Q&A); it builds only once the line moves.

## Line reached

`trickster story orchestrate` prints `Line reached: …` once nothing above the line is open. Day: propose the next
stretch from the stories it names and ask once; only the user's yes moves the line (`trickster story line after <id>
--goal "<goal>" --new`). Night run or Away: no new build, write the specs it names.
First the lens pair: two runs of the read-only `trickster:module-reviewer`, one after the other (the hook refuses a `trickster:card-reviewer` that names
no story), one with the brief line `Lens: windows-process` and one with `Lens: performance`; each reads rule `lens-<name>`
and the diff of all risky changes merged since that lens last ran, and answers in its report; a finding becomes a story
of its own. Each report is `lens-<name>-module-reviewer.md` in the hand-off folder, kept across sessions, with a `Reviewed to: <head sha>`
line; the next run of that lens starts at that sha (no file: the batch's first merge), so a skipped pair is covered too. Also every in-flight branch,
worktree and question in its story, the improvements noted, no agent or process running,
`trickster traps flush --batch` (the queued agent-trap lines, one docs PR), the intake of open GitHub issues, done unprompted
(`gh issue list --state open --json number,title`; a story links issue N by "(#N)" or "issue #N" in its title, details or steps; each unlinked
issue starts in the Inbox with `story idea`; record "(#N)" in its title or details, then `gh issue comment <n> --body "Tracked as story #<id> (<title>)"`;
if gh cannot be read, say so, never call it fine), then `trickster cleanup` (it sweeps what crashes and merges on GitHub left behind; the first
sweep in a clone only prints its list: running it for real is the owner's yes, an agent only shows the list; `--dry-run` shows it any time).
Then the recap when the user is there (skill `recap`), and one line to the user: "Line reached: /clear, then orchestrate".

The next-stretch question offers at most one new track, only for 3 or more open stories in no track sharing an angle (name,
direction in one line, stories; none with 9 active tracks), and each track whose stories are all merged to close. Only
the user's yes writes (`track add`, `track retire`). In Away none is made: the suggestions wait for the return report.

## Usage limit

An agent stopped by a usage limit: note it on its story (job, where it stopped); one wake-up at its reset time that
messages each stopped agent to continue; never a new agent for it.
