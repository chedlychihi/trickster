# notice (read from the skill's steps)

## Slots

- Normal: 2 `trickster:builder` agents, Turbo: 3, Light: 0 (the main conversation builds); every mode 2 `trickster:test-writer` agents and 1 of every
  other role. Never two agents on the same files. Away: one heavy job at a time (`modes.md`).
- Small fixes (up to ~50 lines): yourself, then `trickster:card-reviewer`. Anything bigger: an agent, even docs.

## On every completion notice

Read rule `story-writing` before updating the list (`trickster rule rule:story-writing`).
1. The hook took the agent off its story (fact `agent-stopped`). Read the report, then its whole hand-off; it says
   "Processes left: none", else stop them first. The report's first line is its status: DONE → continue;
   DONE_WITH_CONCERNS → settle each concern or hand it to the reviewer; BLOCKED with a question → answer it from the
   spec and card, then a fresh `trickster:builder` from the hand-off; BLOCKED otherwise → never the same model unchanged: more
   context, a stronger model, a split or a ruling.
2. Save the report with `story log <id> --kind report "<text>"`, never a step; decisions and notes use their log kinds.
   New findings start in the Inbox (`story idea`), then skill `triage`; only accepted to-dos within "Done when" are
   steps. Stage, agent and PR follow from facts. Run `trickster story orchestrate`, surface stale items
   (`stories.staleDays`: keep, snooze, merge or drop); the user confirms drops. Apply `list.md`'s re-triage and the
   migration's "Done when" round: the orchestrator proposes lines, 4 per question, the owner confirms or edits.
3. Built, a card job:
   - Check the diff, not the report: `trickster:card-reviewer` runs `trickster story card review` and reads the diff against the
     card's Spec values. Findings go back to `trickster:builder` with card and hand-off: 2 fix rounds, each re-reviewed, then
     your written ruling per open finding.
   - A UI change (`ui.uxReviewer`): `trickster:ux-reviewer` after the review; the user's look before merge (`ui.lookStep`).
   - `trickster:pr-shipper` ships every built, approved branch with trickster ship outside Light; the main conversation never runs the tests, the check or the ship itself (skill `ship-a-branch`).
4. A slot is free → the pick question: each job's card (`job-card.md`), then the brief (`trickster story card brief
   <id>`). Split a job over 3 fix items, one phase, or 3 pages or screens; files disjoint. A `trickster:builder` past ~150 turns or
   40 minutes hands off; a fresh `trickster:builder` starts from its hand-off.
5. Tell the user in 1-3 lines only what changed for them (a PR merged, a question, a decision).

## Agent rules

- Chain: spec Q&A (main conversation) → `trickster:spec-reviewer` → `trickster:test-writer` → `trickster:builder` →
  `trickster:card-reviewer` → `trickster:ux-reviewer` (a UI) → `trickster:pr-shipper` → `trickster:tracker`.
- Each agent works in its own worktree (skill `worktree`), writes its result to a hand-off file and returns a short
  report; long output to a file. A brief names the job, its branch and its input file, never the rules again.
- Mechanical roles run on cheaper models (`model:` in the role file); a stronger one only for a new shared design.
- A follow-up goes by message to the agent while it still works; after a look, a fresh `trickster:builder` starts from the hand-off.
