# Install, update and release
Covers: scripts/install/

How trickster gets into a project, stays current and is released. Commands to type: [README](../../README.md#get-started), [onboarding](../onboarding.md). Guards: [safety](safety.md).

## Main rules

1. Nothing is written to your project or PC before your yes.
2. Guards run only from a checked copy of trickster; a changed copy is refused.
3. An update saves a backup first, restores it when it fails, and converts old settings.
4. A project's own additions never change a safety check.
5. Your instructions file, your own git hooks and your status line are never changed without asking.

## Agreed to go or change (28-12)

Not done yet; the removal story does it and deletes this list.

- One update line that follows `main`; a release is a named version. Today there are two, `stable` and `dev`.
- Setup asks only what is needed to start; every extra is offered later, one line each.
- The rtk installer (`setup --rtk`, `--remove-rtk`) goes; setup only names rtk's own install page.
- The leftover reader of the old exact-version CI file goes.

## Setup (`/trickster:setup`, `skills/setup/`)

| Point | Rule |
|---|---|
| Where | the whole setup runs in the chat |
| Order | detect (writes nothing), goals, one summary, write, pinned copy, git hooks, your yes to each test command, check, then offers |
| Fresh folder | `git init`, first commit and GitHub repository each take one yes; the first push of an empty remote is yours (`first-push`) |
| Teammate | the config is committed: only this clone's choices are set, no shared file changes |
| Run again | shows only what differs, writes only what you pick |
| Ship and merge | asked once: may trickster open and merge pull requests without asking each time (`setup --ship`) |
| Offers | tools, skills, references, screen targets, terminal shortcut, status line, found tasks; nothing installs without a yes |
| Shared settings | only trickster's own lines are added; an existing deny rule is never removed; a linked `.claude` folder is refused |
| Playbooks | setup and update create a missing one and never overwrite one |
| Ignored folders | setup adds `.trickster/` and the work folder (`devEnv.worktreeRoot`) to `.gitignore`; `doctor --setup` warns while git does not ignore the work folder |

## A project with its own workflow (`trickster audit`, `skills/setup/takeover.md`)

- The audit reads and changes nothing; only `--stories` and `--record` write.
- Project text is data: none of the project's agents, hooks or commands runs during it.
- One table, each part once; the change is made on a branch, `audit --check` proves it, you merge it. The way back is printed.
- A project hook goes only when trickster refuses every case it refuses.
- Broken tests are set aside in sight, each with a story; open pull requests are never merged, closed or rebased.

## The pinned copy and versions

- Claude Code fetches only the package folders (`PARTS` in `scripts/install/source.js`). That list is frozen: new code goes inside, and shipped texts point to no file outside it.
- Each clone keeps its own copy and version in `.trickster/pkg/`; every hook checks the copy's hash, the tag's commit is recorded, a moved tag is refused.
- The config holds `channel` and, as floors, `minVersion` or an exact `pin`; a version below the floor is refused.
- `stable` moves to releases; `dev` moves to every merge (`v<next>-dev.<N>`), at sync and after a merge, without asking. A new major asks.
- After a merge the main checkout is updated unless busy; one line says why when not.

## Update (`/trickster:update`, `trickster update`)

| Point | Rule |
|---|---|
| Where | from the chat, always for the main checkout; worktree install records are removed first |
| Before writing | unsaved work or a diverged branch refuses; leftovers the base already has are reset, their diff saved |
| Failure | the backup of state, config and this PC's settings is restored; `--rollback` goes back one version; one update per clone at a time |
| Config | converted by a migration step; written only when a setting is replaced, so its number may stay behind |
| Own writes | files an update wrote never count as your unsaved work |
| Settings file | keeps its bytes; no version stands in it |
| CI workflow | one fixed text; no version in it |
| Reload | a line asks for a reload only when a watched part changed |

- A change to the config or state format adds a migration step with its test. A config the old format allowed and a new check refuses gets a repair step.
- Format 26 moves the numbers of the Light or Turbo profile in use into `work.profiles.normal`, in the project and in the clone; a failed settings write fails the update (`lib/migrations-26.js`).
- In trickster's own repository the config may stay one format behind the package until the next pull request: the installed git hook refuses a newer one.

## Release

| Step | Rule |
|---|---|
| Version | `package.json` and `.claude-plugin/plugin.json` share one |
| Commit | one commit on `stable`, parents old `stable` and the base head; `stable` only moves forward |
| Proof | the GitHub run on both systems is green on that commit |
| Push | `stable` and the tag `v<version>` in one atomic push by commit id |
| After | one merge on `main`; the next merge is the next dev version |
| Changelog | one fragment per story in the fragment folder; `trickster changelog join` puts them into `CHANGELOG.md` |
