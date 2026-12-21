# One branch and one PR per main story (#1164)

Spec: `docs/specs/one-pr-per-story.md`.

| What | Now |
|---|---|
| `story spec-ready <id> --agreed\|--unattended` on a `## Parts` table | adds one task step `Part <letter>: <concern>` per row (`--serves 1`), no child story; refused without a Done-when line or over 10 open steps |
| `--split` (with `--agreed`) | the owner's yes: part stories as before; refused over steps, with `--still-right`, with `--unattended` |
| size line | `suggest: split into part PRs (<n> build items, over 8)` or a `Split: suggested, <why>` line; never refuses |
| merge | ticks the open part steps |
| row | `parts n/m done` from the part steps; a night run never holds a story with part steps as too big |
| `samePr` | "Put the rest in a step of the same story, or a split with the owner's yes (--split)"; a reopened story may take a new branch or an open, different PR |
| `story reopen` | no longer sets `level: main`; a reopened parent reads its own stage |

Stories that already have part children keep the old path; no config or state change.
