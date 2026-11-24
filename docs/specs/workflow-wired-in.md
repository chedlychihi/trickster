<!-- template: spec -->
# Feature spec: the workflow wired in from setup

Feature: the workflow wired in from setup (#45, v0.1.2)
Goal: after `/trickster:setup`, a fresh session works the trickster way with no brief. In Trial 1 (#41) the main
conversation built by hand: no job card, no agent, no `check --light`, no ship, until told. Setup installed the tools
but not the layer that makes a session use them.
Who: every session in a set-up repository, the owner's and a teammate's, every time.
Flow:
  1. A session starts → the welcome hook (`scripts/hooks/welcome.js`) puts the workflow contract (rule `workflow`) in
     the context: stories, then orchestrate, then test-writer and builder agents or Codex from job cards, then
     `check --light`, then `ship`, then review, then `merge`; the main conversation hands out work and reviews, it
     doesn't build. It runs `trickster story orchestrate` (the hand-off, Needs you, what is in flight) and adds its
     output. It never blocks; a failing check leaves the rest of the welcome intact.
  2. The owner runs `/trickster:setup` → `trickster setup --answers` merges a short `## Workflow` block into the
     project's `CLAUDE.md` (rule `workflow-block`: it points at `trickster rule rule:workflow`). It creates the file when
     missing, adds the block once, and never changes a block the owner edited.
  3. The user types a new request, a feature or a fix ("add X", "fix the login bug") → guided-collab adds context:
     go to skill feature-build (spec, then tests first) and skill orchestrate (story, job card, agents) first; the
     main conversation doesn't build. A question, a review, a read-only ask, `sync` and `tour` are unchanged.
Who can do what: anyone may start a session; only the owner edits the block's text (it is their file).
Created / changed: `CLAUDE.md` (only at `setup --answers`, after the owner's OK of the summary); nothing else. The
  welcome writes nothing but the existing seen-users file.
Ends / cleanup: the orchestrate check takes the coordinator lock and releases it; a lock held by another orchestrator
  is not touched.
Settings: none. An `override` extension replaces rule `workflow` (the contract) or rule `workflow-block` (the CLAUDE.md
  text) with the project's file (Spec values, "Overrides").
Notifications: none.
Touches: hook welcome (playbook, tour, overrides lines stay); hook guided-collab (build request, sync, tour stay);
  `scripts/install/setup.js`; skill setup; the orchestrate session-start check.
Reuse: contract and block text are core rules read through `overrides.js:resolve` (the project's override wins);
  the orchestrate output is `scripts/story/orchestrate.js` run as `trickster story orchestrate`; the request test
  extends `guided-collab.js:promptContext`; the CLAUDE.md write is one more step of `setup.js:apply`, with the
  `writeText` of `scripts/lib/artifacts.js`.
Not included: a new hook or skill; changing a project's `CLAUDE.md` outside the block; enforcing the contract (a
  hook refusing an edit by the main conversation); a per-project contract beyond the override.
Open questions: none (decisions below).

## Spec values

- Rules (new, in `rules/`): `workflow.md` (the contract, read by the welcome) and `workflow-block.md` (the text of the
  CLAUDE.md block, under the `## Workflow` heading the code adds).
- The block is "added once": a `## Workflow` heading in `CLAUDE.md`, edited or not, means the file is left as it is.
  A missing `CLAUDE.md` is created with the block alone; an existing one gets the block appended after its text.
- Welcome: the contract goes to every session (owner and guest); the orchestrate output follows it. A failure of the
  check (the lock held, an error) is dropped and the exit code stays 0.
- guided-collab: a prompt that starts with an imperative request (add, build, create, implement, make, fix, change)
  or says it wants a feature or a fix gets the context; a question ("how do I add...", "what does...") or a review
  gets none.
- Project-neutral: no project's words in the core.
- Issue intake: the session-start check (`orchestrate.js` main: `trickster story orchestrate`, the welcome) lists each
  open GitHub issue no story links (a story links issue N by "(#N)" or "issue #N" in its title or details, or a
  recorded link). Issue titles have whitespace collapsed, are trimmed and cut to at most 80 characters on one line.
  The fix: triage it into a step on an existing story, or at most one new sub-story under the
  right main story, then `gh issue comment <n> --body "Tracked as story #<id> (<title>)"`. gh unreadable gives the
  "gh couldn't be read" line, never "fine". `trickster doctor` notes each such issue ("note:", exit stays 0). Skills
  `triage` and `orchestrate` (session start) say to do this without being told. Tests: `test/issue-intake.test.js`.

## Test plan

Journey welcome (`test/workflow-wired-in.test.js`):
  1. A session starts for the owner → the context holds the contract's steps in order (stories, orchestrate,
     test-writer, builder, Codex, `check --light`, ship, review, merge) and that the main conversation doesn't build.
  2. A saved session hand-off → the context holds it and the orchestrate lines; no coordinator lock is left.
  3. Refused: another coordinator holds the lock → exit 0, the contract is still there, the other's lock stays.
  4. An override of rule `workflow` → its text is used, the core text is not.
Journey setup (`test/workflow-wired-in.test.js`):
  1. `setup --answers` in a repo with no `CLAUDE.md` → the file has one `## Workflow` block naming `rule:workflow`;
     a re-run changes nothing.
  2. An existing `CLAUDE.md` → its text stays first and unchanged, the block follows once; an edited block or the
     owner's own `## Workflow` section is never changed.
  3. An override of rule `workflow-block` → its text is the block's; invalid answers write no `CLAUDE.md`.
  4. Skill setup names the `CLAUDE.md` Workflow block.
Rules (unit tests): `guided-collab.js:promptContext`: "add ..." and "fix ..." requests name feature-build, orchestrate
  and the story; a question, a review, a read-only ask and "continue" get null; `sync` is unchanged.
Test files: `test/workflow-wired-in.test.js`
The real run (the owner's acceptance test, not a suite test): in a freshly set-up repository, a new session given only
  "add X" adds a story, writes the job card and starts agents, without being told.

## Status

Built: rules `workflow` and `workflow-block`, the welcome contract and orchestrate output, the setup block,
the guided-collab request match and the setup skill. Tests first: the branch's failing tests preceded implementation.
The real run (a fresh session given only "add X") is open.
Round 2 built: brief and polite-request routing, an unreadable-contract fallback and a shorter welcome check timeout,
plus open-issue intake in orchestrate, advisory doctor notes and the session-start triage instructions.
