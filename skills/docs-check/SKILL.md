---
name: docs-check
description: Use when merges landed (daily), once a month, after a big refactor or file move, or when the user asks whether CLAUDE.md, the docs and the skills are up to date.
---

# Docs check

CLAUDE.md is read at every session start and a module's note before changing it: a stale line sends every later
session the wrong way. Keep the chat short: what was stale, what you changed. Templates: rule `doc-templates`.

- **Daily** (after a batch's merges): the docs the merged PRs should have changed and didn't (`runtime.docsMap` maps
  code folders to their notes; the docs-impact check comes in phase 5). One docs PR, merged when green.
- **Weekly**: the full pass below, plus a rule said twice merged into its one home and each doc near its size limit
  pruned (its removed lines listed for the user's OK).
- **Monthly**: the full pass.

1. **Paths**: every path in backticks that no longer exists (`git ls-files` against the docs' backticked paths).
   Moved → the new path; removed → the sentence rewritten or removed.
2. **What changed**: `git log --since="1 month ago" --name-only --format=` over `runtime.paths`; for each area its
   note (`runtime.docsMap`), each claim checked against the code (names, defaults, limits, "off by default").
3. **CLAUDE.md stays short**: commands, process rules, git workflow, cross-cutting rules. A paragraph about one area
   moves to its note, one line left. `trickster doctor --audit` checks the sizes (CLAUDE.md 8 KB at most).
4. **Skills and agents**: each names commands and files that still exist, doesn't contradict CLAUDE.md, and its
   description says only when to use it ("Use when …"). An override (`trickster doctor`) is the project's: check it
   against the core version it replaced.
5. **Fix** in one `docs/` branch from `origin/<base>`, no code change. Rerun step 1 before the PR.

Don't rewrite style or reorder text that is still right; change only what the code contradicts.
