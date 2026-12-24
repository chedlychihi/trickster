# Playbook loop: fix the playbook, not the chat

A correction given once is followed by every later session, on every clone and by every agent, because it lives in
the project's shared playbook, not in one computer's private memory or one chat.

CLAUDE.md keeps project facts and hard rules. Shared working rules go to the team playbook; the owner's own workflow
goes to the owner playbook. Setup and update show a stays / team / owner table for existing working rules and move
lines only on the owner's yes; the code never moves them by itself (setup may append its existing Workflow block).

## The loop

- The user corrects Claude ("never do X") → in the same turn Claude writes the rule line into its one home (the
  project's CLAUDE.md, a skill, the team playbook, the agent traps), adds a check where one can catch it (a test, an
  audit), and a step "Playbook: <file> now says …" on the story that caused it. The retro counts those steps.
- An agent's work comes back wrong → name the rule that was missing or unclear, change it (one line, its one home),
  add the check, and rerun the job from the fixed rule (a fresh brief); never patch it in the chat.
- A problem that holds work up (a bug, a workflow problem, a redundant step) states its root cause first: the story's
  first goal is finding why it happened and improving that cause (the rule, gate, prompt or code that let it happen),
  then the fix of today's case.
  Once the root cause is fixed, the lesson goes where agents read it: a line in the project's team playbook (or the owner playbook), or a trap that stops the mistake (`trickster rule rule:agent-traps`, `scripts/lib/traps.js`), in the same PR as the fix.
- Scope: anything that held work up (a gate refusal, a review round, a failed or stuck agent, a redundant step, a bug met while working), and avoidable work nobody complained about (a review, run or wait that changed nothing: look for it when a story ends); a plain feature request is not in scope.
- Order: a blocker gets the smallest unblock now; its story stays open until the root cause is found, improved and the lesson is recorded.
- Lesson home: if a script can detect the mistake, a trap stops it; else one playbook line. The orchestrator proposes the home, the owner says yes, it lands in the fix's PR.
- A refusal that repeats (`trickster story lessons`, when the line is reached): when `[told: trap …]` shows, agents already read it, so the fix is a story for the check (the refusal prints the exact command to run, or the check does it itself), never more text; else a script can detect it: one trap line; else one playbook line.
- Every new story or behaviour change, an owner-dictated rule included, gets one Q&A round before its test-writer.
- A finding class seen twice in verdicts, or an important finding, goes to the lesson home above.
- A lesson (a `correction` entry, `<id>.r<n>`) that got its home is closed: `trickster story retro close <id>.r<n>
  --home "<file or #story>"`, or `--reason "<text>"`. An open one keeps its story out of the archive.
- A mistake two agents made → one trap line queued with `trickster traps add "<line>"` (flushed to the traps file's
  docs PR when the line is reached; the agent traps: `trickster rule rule:agent-traps`).
- A product gap (the flow let a mistake through that any user could make without knowing the feature) is fixed in its
  home in the same session, on its own small branch and PR, before the job goes on; never a note or a story for later.
- Private memory keeps only personal facts (hours, this computer's tools), never a rule.

## The two playbooks (the mechanism; each project writes its own content)

- The team playbook (`playbook.team` in `trickster.config.json`): every rule that makes the work better, the same for
  every person, clone and agent. Read at every session start (hook welcome names it).
- The owner playbook (`playbook.owner`): only the owner's own workflow (their role, questions, focus, owner-only
  automation). Read on the owner's clone only: `project.owner` is this clone's GitHub login or git user name.
- One rule per line, under topic headings; a rule said twice is merged into its one home.
- Named concept: a rule opens with the established name of its idea ("Risk-based testing: ..."), then says it in plain words. No established name: none is made up.
- A core rule the project wants different is an override (`trickster doctor` lists it), never an edit of the
  pinned package; safety gates are never overridden.
- Templates: `trickster rule rule:team-playbook`, `trickster rule rule:owner-playbook` (headings only).
