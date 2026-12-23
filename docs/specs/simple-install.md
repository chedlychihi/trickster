<!-- template: spec v3 -->
# Feature spec: one-command install, released by default (#784)

Goal: a new user installs with one command and gets a release; the dev code is opt-in by a suffix.

## Spec values

1. A branch `stable` holds the latest release. Install:
   `claude plugin marketplace add chedlychihi/trickster#stable --scope project --sparse <folders>`, then
   `claude plugin install trickster@trickster --scope project` (the folders: `workflow-gaps-run-22-12.md` value 2), then
   `/trickster:setup`. Dev: the same with `#main`.
2. A release is one commit on `stable`: the base head's files with `package.json` and `.claude-plugin/plugin.json` at
   `<version>`, with parents `[old stable, base head]` (the first release: `[base head]`), tagged `v<version>`. The
   release is this commit, not a tag on the base; projects follow `stable`.
   `stable` is then at that tag. It moves by fast-forward only; never force-pushed or deleted. The main conversation
   pushes it on the owner's yes. A GitHub ruleset on `stable` (no force-push, no delete) is the owner's to add.
3. Before the tag: the GitHub run on both systems checks that commit and is green. After the tag: one merge on the base, so dev
   clones have a tag newer than the release (until then their update fails).
   `#main` installs when the head is tagged; if setup refuses an untagged head, use the newest dev tag.
4. Setup writes the branch the install follows (`ref: stable`) and sets the release channel; from a dev version it
   writes `main` and sets the dev channel. No code change.
5. After release `0.2.0` the next merge on the base is `0.2.1-dev.1` (`scripts/lib/dev-version.js`). No code change.
6. README's install section is the two commands, `/trickster:setup`, and the check line. It no longer looks up a tag
   or calls the repository private. `gh auth login` stays (pull requests need it).
7. `CLAUDE.md` "Releases" says value 2 and 3.

## Touches

`README.md`, `CLAUDE.md` (Releases), this spec. No code.

## Alternatives and non-goals

No-suffix command (GitHub's default branch becomes `stable`): not taken, pull requests would point there. A
`release` command: not built until a second release shows the manual steps are worth it. Git stays required.

## Design probe

Uncovered: a Claude Code without `--sparse` leaves it out and gets the full package.
General form: any channel is a ref after `#`.
Wins: two commands; no code in the installer.
Cost: one manual release step per version.
Changeability: where users land is one branch pointer.

## Rollout

The first release is `0.2.0`, tried with a separate Claude folder (`stable` is not on origin before it); the owner adds a
GitHub ruleset on `stable` (no force-push, no delete); real run; the next merge gives `0.2.1-dev.1`. The steps:
`friends-release.md`, "The day".

## Contract

Users depend on `chedlychihi/trickster#stable` and `#main` staying valid.

## Test plan

- `test/phase4b-docs-targets.test.js` and `test/phase4b-docs.test.js` stay green with the new README.
- Real run (the owner): value 1 on a new project, both with no `trickster` marketplace yet and with one already
  added (`--marketplace` registers it in user settings; the second case is unproven), then `trickster doctor --setup`
  all `ok`.

## Status

08-12: specced (owner: `#stable`, release 0.1.4 now). Next: README and CLAUDE.md, then the release.
