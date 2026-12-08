---
name: setup
description: "Use when the user types /trickster:setup, asks to install, set up or configure trickster in this repository, or a teammate's clone has a trickster.config.json but no pinned copy yet."
---

# Setup

You guide the whole setup in the chat. The owner never types into a terminal Q&A. Run each step yourself with the
`trickster` command (the plugin puts it on your shell's PATH). One command per step; say what each did in one line.

Read `CLAUDE.md`. When it holds working rules, show the owner a table with the actual lines and their proposed home:

| Split | Home | Lines |
| --- | --- | --- |
| stays | CLAUDE.md | Project facts and hard rules |
| team | Team playbook (`playbook.team`) | Working rules for every person, clone and agent |
| owner | Owner playbook (`playbook.owner`) | The owner's own workflow |

Move those lines only on the owner's explicit yes through the question tool; otherwise leave them where they are.
The code never edits CLAUDE.md for this split; setup's existing Workflow block append stays. New corrections follow
`playbook-loop`. Check this split on a configured clone too.

1. **Detect.** Run `trickster setup --detect`. It writes nothing. It prints JSON:
   - `answers`: project (name, owner, brief, clone letter), branches (base, live), lanes (name, command, files),
     extras (ui: `false` for no UI, else command, url, files, tokens, reference; codex, need).
   - `found`: languages, whether Codex is on PATH, the personal tools not installed.
   - `hooks`: the project's own git hooks (`path`, `names`), or `path: null`.
   - `configured`: true when `trickster.config.json` exists (a re-run, or a teammate's clone).
   - `allow`: trickster's own allow rules not yet in `.claude/settings.json` (its CLI, `npm test`, the git flow,
     read-only helpers; never an arbitrary-code pattern).
   If it fails on `.claude/settings.json`, name the file and the error, and stop until the owner fixes it.
2. **Confirm one summary** with the question tool (AskUserQuestion). Show everything detected in one question:
   project, branches, each lane with its command and files, UI, Codex. Offer "Looks right" and "Change something".
   Ask separately only what detection cannot know:
   - the one-paragraph brief (empty is fine),
   - when `hooks.path` is set: "Your repository has its own git hooks in <path> (<names>). Run them after
     trickster's (chain)?" Never change `core.hooksPath` without this yes.
   - when `allow` is not empty: "Allow trickster's own commands without a prompt?", listing every rule of `allow`.
     A yes sets `extras.allow` to true in the answers; a no leaves it out (nothing is allowed).
   Nothing is written before the owner's OK.
3. **Write.** Save the confirmed answers as JSON in your scratchpad (the `answers` shape from step 1). Run
   `trickster setup --answers <file>` (on a re-run Claude Code asks the owner first: every `trickster setup` has an
   ask rule, and a subagent never runs it). It writes:
   - `trickster.config.json`
   - the `.trickster/` line in `.gitignore`
   - the plugin pin, the `ask` rules for `trickster approve` and `trickster setup` and, with `extras.allow`, the allow rules in
     `.claude/settings.json` (on a dev version, a config with no `channel` gets `"channel": "dev"`; a `channel: "dev"` project
     keeps `"trickster": "dev"` and gets no marketplace ref: its version is the clone's `.trickster/pkg/current.json`)
   - the `## Workflow` block in `CLAUDE.md` (added once, never changed after)
   - missing team and owner playbooks, from the templates' title and headings; existing files are never changed
   - the clone letter
   It runs no lane command. With invalid answers it writes nothing: fix them and run it again.
4. **Pinned copy.** Run `trickster update`. It saves this version's SHA-verified copy, which the hooks run.
5. **Git hooks.** Run `trickster doctor --git-hooks`, with `--chain` when the owner said yes in step 2. Without that
   yes, skip this step and say the git safety hooks are off until they choose.
6. **Lane approvals.** For each lane, run `node "<abs path>/bin/trickster.js" approve <lane>` (the line `trickster check`
   prints; also `approve screenshot` for a UI).
   Claude Code shows the owner an Allow prompt for each: that prompt is the approval. You never approve your own lane
   commands, and you never edit `approvals.json`. A declined prompt leaves that lane unapproved; `trickster check`
   will name it.
7. **Check.** Run `trickster doctor --setup` and report its lines.
8. **PATH shim (last step).** Offer with the question tool: "Put `trickster` on your own terminal's PATH? It adds
   `~/.trickster/bin` (Windows: `%USERPROFILE%\.trickster\bin`, your user PATH only) and the shim runs the nearest
   project's pinned copy." On yes, run `trickster setup --shim`; on macOS and Linux it prints one line for the shell
   profile: show it, never edit the profile yourself. On no, change nothing. `trickster setup --remove-shim` undoes it.
9. **Then:**
   - Say what to commit: `trickster.config.json`, `.gitignore`, `.claude/settings.json`, `CLAUDE.md`, both playbooks, in one PR. Its merge goes
     through GitHub, because `trickster merge` needs a config on the base.
   - For a UI project, screenshots need an installed Chrome or Edge (`trickster shot`, or `ui.browser`); offer Playwright's
     browser (`npx playwright install chromium`) only for measuring screens against target pictures. The owner runs it.
   - Show the Walkthrough from skill `where`.

Every clone is set up the same way, with no extra steps. When `configured` is true (the config is already committed),
show the summary for information and run steps 4-7. The clone letter stays `a`. A second clone of the same person's
work is optional: `trickster story clone b` there.
