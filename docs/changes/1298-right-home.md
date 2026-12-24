# Every playbook line lives where it is needed (#1298)

A correction goes to its right place at once, a full playbook offers a clean-up, and a documentation audit sorts rules scattered over many files.

| Change | Result |
|---|---|
| Rule `playbook-homes` | One table of nine homes; `playbook-loop`, setup, update and the correction reminder point at it |
| Area rules | Builder, test-writer, reviewer, fixer and the job card read `.claude/rules/*.md` whose `paths:` match |
| A playbook over `docs.sizes.rule` | Named at session start and by `trickster doctor`; nothing moves without a yes |
| New docs under `.claude/rules` and `.claude/agents` | Accepted by the doc check, also with `docs.homes` set |
| `trickster audit` in a set-up project | Sorts the docs' working rules (`skills/setup/audit.md`); the take-over files a story for it |
| `docs-check` | Only reports a double rule, for the documentation audit |

Replaces Spec value 6 of `docs/specs/playbooks.md` (stays / team / owner).
