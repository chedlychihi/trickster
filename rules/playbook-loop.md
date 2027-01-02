# Playbook loop: fix the playbook, not the chat

A correction given once is followed by every later session, on every clone and by every agent, because it lives in
the project's shared playbook, not in one computer's private memory or one chat.

Where a line lives has one table: rule `playbook-homes` (`trickster rule rule:playbook-homes`). Setup and update sort
existing working rules by it and move lines only on the owner's yes; the code never moves them by itself (setup may
append its existing Workflow block).

## The loop

- The user corrects Claude ("never do X") → in the same turn Claude writes the rule line into its one
  home (rule `playbook-homes`), adds a check where one can catch it (a test, an
  audit), and a step "Playbook: <file> now says …" on the story that caused it. The retro counts those steps.
- An agent's work comes back wrong → name the rule that was missing or unclear, change it (one line, its one home),
  add the check, and rerun the job from the fixed rule (a fresh brief); never patch it in the chat.
- A problem that holds work up (a bug, a workflow problem, a redundant step) states its root cause first: the story's
  first goal is finding why it happened and improving that cause (the rule, gate, prompt or code that let it happen),
  then the fix of today's case.
  Once the root cause is fixed, the lesson goes where agents read it: its home by rule `playbook-homes`, in the same PR as the fix.
- Scope: anything that held work up (a gate refusal, a review round, a failed or stuck agent, a redundant step, a bug met while working), and avoidable work nobody complained about (a review, run or wait that changed nothing: look for it when a story ends); a plain feature request is not in scope.
- Order: a blocker gets the smallest unblock now; its story stays open until the root cause is found, improved and the lesson is recorded.
- Lesson home: the first row of rule `playbook-homes` that fits. The orchestrator proposes the home, the owner says yes, it lands in the fix's PR.
- A refusal that repeats (`trickster story lessons`, at a night's end): when `[told: trap …]` shows, agents already read it, so the fix is a story for the check (the refusal prints the exact command to run, or the check does it itself), never more text; else its home by rule `playbook-homes`.
- Every new story or behaviour change, an owner-dictated rule included, gets its question rounds before its test-writer: the rounds of rule `feature-spec`, before the draft.
- An important finding goes to the lesson home above.
- A cause seen in two stories (`trickster story lessons`, at a session's and a night's end; `lessonMin` sets the number):
  for each `ask`, read those stories' reviewer hand-offs and propose one line with its home, the first that fits: a script
  can catch it: the team playbook until the check merges (rule `playbook-homes`, row 2); about a screen:
  `docs/rules/taste.md`; its files can be named (preferred): `.claude/rules/<area>.md` with `paths:`; else the team
  playbook. Causes that mean the same are one proposal.
  - Yes: one physical line that ends `(lesson: <cause>, <yyyy-mm-dd>)`, with one cause's name, and ships like any rule change. "Make it
    a check": write the marked line at once; the check's story removes it at its merge.
  - No (the main conversation only, once for each name): `trickster story log <id> --kind decision --source "<the user's
    words>" "no lesson: <cause>"`, on one of its stories. A newer finding opens the cause again.
  - `came back`: the line was broken. Never add a second line: make it better at the same size with a new date, or make it
    a check. A no is recorded the same way.
  - Unattended: the proposal goes into the return report; nothing is written or recorded.
- A lesson (a `correction` entry, `<id>.r<n>`) that got its home is closed: `trickster story retro close <id>.r<n>
  --home "<file or #story>"`, or `--reason "<text>"`. An open one keeps its story out of the archive.
- A mistake two agents made → its home by rule `playbook-homes`. Only trickster's own repository also adds an agent-traps
  line, in the fix's PR (the agent traps: `trickster rule rule:agent-traps`).
- A product gap (the flow let a mistake through that any user could make without knowing the feature) is fixed in its
  home in the same session, on its own small branch and PR, before the job goes on; never a note or a story for later.
- Private memory keeps only personal facts (hours, this computer's tools), never a rule.

## The two playbooks (the mechanism; each project writes its own content)

- The team playbook (`playbook.team` in `trickster.config.json`): the working rules every session needs, the same for
  every person, clone and agent. Read at every session start (hook welcome names it).
- The owner playbook (`playbook.owner`): only the owner's own workflow (their role, questions, focus, owner-only
  automation). Read on the owner's clone only: `project.owner` is this clone's GitHub login or git user name.
- One rule per line, under topic headings; a rule stands once; the documentation audit sorts doubles.
- Named concept: a rule opens with the established name of its idea ("Risk-based testing: ..."), then says it in plain words. No established name: none is made up.
- A core rule the project wants different is an override (`trickster doctor` lists it), never an edit of the
  pinned package; safety gates are never overridden.
- Templates: `trickster rule rule:team-playbook`, `trickster rule rule:owner-playbook` (headings only).
