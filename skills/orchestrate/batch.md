# batch (read from the skill's steps)

## Merging

- Merge a green, approved PR yourself with `trickster merge <pr> --auto`: it merges only when the owner's autoMerge switch is on
  (`trickster switch`), and a risky PR only in a night run (the nightRun switch; it lapses by itself at its clock time and starts no Away).
  A refused or risky PR stays open and your reply says "ready, waits for you". Never run a plain merge without the owner's yes.
- Merge approved PRs as a train (`trickster merge --train --auto`: one gate run, merged in order, a red train split in halves).
  With the autoMerge switch on, start one when 2 or more PRs are ready, or one has waited `merge.trainWaitMinutes` (default 15);
  without it, say one line "N PRs ready: trickster merge --train". Away merges as `work.awayMerge` allows (`modes.md`), never a `ship-blocker` or `hotfix` story's PR: it is built and reviewed, and its merge waits under Needs you. Agents never start a train.
- The PR without shared code first; work held for a merge (file moves, shared refactors) starts once nothing open uses
  those files.

## Main stories

A story with part stories (a split the owner said yes to, `--split`) is a main story (`story set <id> --parent <n>`; no limit) and closes by itself once every part is done
or dropped. After an update the first close waits: `story upkeep` lists, the owner says yes, then `story upkeep --yes`.

## Improvements

During a batch, note what the runs show: a slow step, a fix made twice, a flaky test, an agent far over its time, a
manual step the user keeps doing, a rule an agent missed. Before Batch done: up to 3, each with its evidence, as
triaged stories offered in the next batch question. New tooling only for a failure seen twice. Before this list, run
learn as in skill `session-end` (step 6): its ideas count in the same 3 and show in the same line.
Then run `trickster story lessons`: each repeated refusal it lists counts in the same 3, the most frequent first among them, with
its count as evidence and its fix chosen as in rule `playbook-loop`. Unattended, they go to the return report with the other ideas.

## During the batch

- The main chat stays open for new ideas: never dropped; an idea or wish first gets its Q&A
  (`idea.md`).
- Taste: the user picks other than the recommended, or says "change something": a dated line in `docs/rules/taste.md`.

- At about 70% of the batch merged, draft the next batch as one proposal (specs, critique, one Q&A); it builds only after Batch done.

## Batch done

Every batch story merged or waiting only on the user, and `trickster story orchestrate --batch-done` passes (refused
while a built story waits to ship). Then the improvements noted, every in-flight branch, worktree and question in its
story, no agent or process running, `trickster traps flush --batch` (the queued agent-trap lines, one docs PR), then the intake of open GitHub issues, done unprompted
(`gh issue list --state open --json number,title`; a story links issue N by "(#N)" or "issue #N" in its title, details or steps; each unlinked
issue starts in the Inbox with `story idea`; record "(#N)" in its title or details, then `gh issue comment <n> --body "Tracked as story #<id> (<title>)"`;
if gh cannot be read, say so as skill `triage` does), `trickster story batch done` (it prints each finished track as `Track <name>: all <n> stories merged: close it?`; the ideas filed during the batch start their 14 days now, their count
printed; with a plan open, `story status` shows its features (Done, Added, Taken out) in place of the goal steps; it also sweeps what crashes and merges on GitHub left behind (`trickster cleanup`; the first sweep in a clone only prints its list and the command: running it for real is the owner's yes, an agent only shows the list; `trickster cleanup --dry-run` shows it any time); `batch clear` is its alias; up to three new slow test files are then measured in the background and the cause goes on the finding's line, `trickster tests why <file>` asks by hand), the recap when the user is there (skill `recap`), and one line to the user: "Batch done: /clear, then orchestrate".

The triage pass (skill `triage`) runs right after `story batch done`, when anything is untreated or due; never at session start or after a merge.
`trickster story triage pack` writes the pile to one file. Fewer than 5 items: answer it yourself, no agent; else one agent on the cheapest model reads that file only.
`trickster story triage check <answer>` sets the homes and prints a numbered list, 20 at a time, a round each: put it in one question, all, all but the numbers typed
(`story triage apply <answer> --except 3,7`) or none; apply prints the next 20 and the owner may stop after any round. Away: the return report says what waits.

The Batch done question reads `trickster story track loose` once (open accepted stories in no track with aim, gain, size, then the declined names), never
each story; none at session start. It offers at most one new track, only for 3 or more loose stories sharing an angle (name, direction in one line, stories;
none with 9 active tracks; a declined name is not offered again, `track decline "<name>"`), and each finished track to close. Only the owner's yes writes
(`track add`, `track retire`; `track keep <track>` keeps one open until more of it merge). In Away none is made: the suggestions wait for the return report.

## Usage limit

An agent stopped by a usage limit: note it on its story (job, where it stopped); one wake-up at its reset time that
messages each stopped agent to continue; never a new agent for it.
