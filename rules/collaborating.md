# Working together with Claude Code

For every person on a trickster project. Tell Claude what you want; it follows the steps below. Each clone keeps its
own story list; merged PRs keep the two in step (`trickster story watch`).

## What to type, what Claude does

| You type | Claude does |
|---|---|
| The idea, in a few words (no brief) | Reads the code, asks the spec questions (short rounds; a new screen starts from three rough looks), writes the spec with a Test plan |
| An idea or a wish ("what if …", a long message still being thought through) | Plays it back as a table, asks its first questions at once, and you pick **spec now** or **save**; nothing is agreed, specced or built before your answer. It is recorded in the Inbox the same turn |
| "build it" | Tests first (they fail), then the code until they pass, then the docs |
| "ship it" | The local check, then the PR into the base branch (skill `ship-a-branch`) |
| A bug | Starts from a failing regression test, then fixes |
| `sync` | Brings your clone onto the latest base branch and lists the rule changes (skill `sync`) |
| `tour` | A 5-step tour of how we work |

A pasted brief (a long one is first discussed as an idea) is treated as answers to the questions, never coded from and never committed (hook guided-collab).

When your idea changes a page's look or content (a menu section counts), Claude calls it a screen story in the first message about it; not for `Words:` specs or projects without `ui.files`.

## Never

- A PR from the GitHub website: it goes through `gh pr create` from here (hook pr-format checks its body).
- A merge before the PR's local-check status (`prGate.status`) is green.
- A commit or push on a protected branch (`branches.protected`), `--no-verify` or a `core.hooksPath` change: the git
  safety hooks refuse them for everyone.
- Pushing to, rebasing or force-pushing a branch you didn't create; merging or closing someone else's PR.

## Branches

| Work | Branch from | PR into |
|---|---|---|
| A story (feature, fix, docs, chore) | `origin/<base>` | `<base>` (`branches.base`) |
| A live hotfix | `origin/<live>` | `<live>` (`branches.live`), then merged back into `<base>` |

- Branch names carry the story's ref with the clone's letter (`feature/a-7-cart-page`): `trickster story pr-name <id>`.
- `gh pr list` shows the other person's PRs: avoid their files, or say so in the PR.
- A moved or renamed file leaves a one-line pointer at its old path for a few weeks.

## Owner and collaborator

The owner (`project.owner`) reads the owner playbook on their clone; everyone reads the team playbook (rule
`playbook-loop`). A correction goes to its home the same turn (rule `playbook-homes`), so both clones follow it.
