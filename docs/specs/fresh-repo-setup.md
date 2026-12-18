# Setup on a fresh repository (#697)
<!-- template: spec v4 -->

## Problem
First trial on an empty repo (`games`, 18-12): setup ends by telling the owner to run a push that trickster itself
refuses to Claude, offers no work branch, and does nothing in a folder with no git or no GitHub `origin`.

## Values
1. No git, or no `origin`: setup offers, with one yes each: `git init -b <base>`, the first commit, and
   `gh repo create` (private or public, asked). Without `gh`, it prints the commands and continues.
2. `origin` has no base branch at all: after the owner's yes in setup, a setup script pushes the first commit to the
   base. The script pushes only when the remote has no base branch; any other state is refused. The deny rules and the
   git hook stay as they are.
3. After that first push setup asks which branch to work on: story branches off the base (recommended), or a long-lived
   `dev` branch with the base only for releases. The choice is saved and setup leaves the clone on it.
4. `origin` already has commits: as today, a setup branch and one PR.
5. Every step says what it did in one line; a failed step says what to run and stops there; running setup again
   continues from the state it finds.

## Design probe
Uncovered: non-GitHub remotes stay unsupported (README says GitHub)
General form: one repo-state check (no git, no origin, empty origin, has base) that setup and doctor both read
Wins: a new project reaches its first story with no typed command
Cost: one new script and a few questions in setup
Changeability: a new repo state is one entry in the check

## Touches
skills/setup/SKILL.md, scripts/setup (the repo-state check and the first push), scripts/lib/config (the `dev` branch
choice), scripts/cli.

## Test plan
Journeys on temp folders with a local bare repository as `origin` and a fake `gh`: plain folder; git without origin;
empty origin (pushes once, a second run pushes nothing); origin with commits (no push to the base); declined answers
change nothing; a push that fails leaves the state and names the command; each branch choice.

## Status
18-12: owner Q&A: setup pushes the first commit; the branch choice is asked in setup; a plain folder is offered
`git init` and the GitHub repository. Next: spec-reviewer critic, then tests and the build.
