# Workflow self-fixes (story #38)

Moved out of [trickster.md](trickster.md) (one doc stays under the 800-line limit); the design and phase plan stay there.

Six fixes to how the orchestrator and its agents run, met in real batches (causes on story #32). Tests:
`test/workflow-self-fixes.test.js`.

Status: built; tests-first commit `a146955` (Tests first: workflow self-fixes (failing)).

1. Role names: a skill or rule names an agent as `trickster:<name>` (the Agent tool's type), and `<name>` is a file in
   `agents/`. Bare in prose is for skills and rules (`skill retro`) only.
2. The agent's story: `scripts/hooks/agents-status.js` gives an agent a story only from "card on story #N" or when the
   brief names exactly one story id. Several ids without "card on story #N": no story (the entry shows the description).
3. Main-story guard: a main story (one with sub-stories) takes no job card (`story card save` refuses, naming its
   sub-stories) and the hook puts no agent on it.
4. One parity file: a rule or skill names `docs/parity.md` as the one parity checklist; a brief never invents another.
5. Ship: `skills/ship-a-branch/SKILL.md` names `trickster ship` (no "by hand", no "phase 5");
   `skills/orchestrate/notice.md` says `pr-shipper` ships outside Light mode.
6. Done gate: a `shipped` fact ticks the story's open task whose text starts with "ship", a `merged` fact the one
   starting with "merge" (case-free), so a merged story reaches Done without hand ticks.
