# notice (read from the skill's steps)

## Slots

- Normal: 2 builders, Turbo: 3, Light: 0 (the main conversation builds); every mode 2 test-writers and 1 agent of every
  other role. Never two agents on the same files.
- Small fixes (up to ~50 lines): yourself, then `card-reviewer`. Anything bigger: an agent, even docs.

## On every completion notice

1. The hook took the agent off its story (fact `agent-stopped`). Read the report, then its whole hand-off; it says
   "Processes left: none", else stop them first. The report's first line is its status: DONE → step 3;
   DONE_WITH_CONCERNS → settle each concern or hand it to the reviewer; BLOCKED with a question → answer it from the
   spec and card, then a fresh builder from the hand-off; BLOCKED otherwise → never the same model unchanged: more
   context, a stronger model, a split or a ruling.
2. Update the story (a step; stage, agent and PR follow from the facts), then `trickster story orchestrate`.
3. Built, a card job:
   - Check the diff, not the report: `card-reviewer` runs `trickster story card review` and reads the diff against the
     card's Spec values. Findings go back to the builder with card and hand-off: 2 fix rounds, each re-reviewed, then
     your written ruling per open finding.
   - A UI change (`ui.uxReviewer`): `ux-reviewer` after the review; the user's look before merge (`ui.lookStep`).
   - Then ship it (skill `ship-a-branch`); `pr-shipper` only for a conflict or a red check.
4. A slot is free → the pick question: each job's card (`job-card.md`), then the brief (`trickster story card brief
   <id>`). Split a job over 3 fix items, one phase, or 3 pages or screens; files disjoint. A builder past ~150 turns or
   40 minutes hands off; a fresh builder starts from its hand-off.
5. Tell the user in 1-3 lines only what changed for them (a PR merged, a question, a decision).

## Agent rules

- Chain: spec Q&A (main conversation) → spec-reviewer → test-writer → builder → card-reviewer → ux-reviewer (a UI) →
  pr-shipper → tracker.
- Each agent works in its own worktree (skill `worktree`), writes its result to a hand-off file and returns a short
  report; long output to a file. A brief names the job, its branch and its input file, never the rules again.
- Mechanical roles run on cheaper models (`model:` in the role file); a stronger one only for a new shared design.
- A follow-up goes by message to the agent while it still works; after a look, a fresh builder starts from the hand-off.
