---
name: docs-check
description: Use when the `Due:` docs check line shows (weekly, after merges), after a big refactor or file move, or when the user asks whether CLAUDE.md, the docs and the skills are up to date.
user-invocable: false
---

# Docs check

CLAUDE.md is read at every session start and a module's note before changing it: a stale line sends every later
session the wrong way. Keep the chat short: what was stale, what you changed. Templates: rule `doc-templates`.

Start agent `trickster:docs-checker` for either pass.

- **Weekly**: the full pass below, plus each doc near its size limit pruned (its removed lines listed for the user's
  OK). A rule said twice is only reported, for the documentation audit.
- **On request**: the full pass, or the named docs.

1. **Paths**: every path in backticks that no longer exists (`git ls-files` against the docs' backticked paths).
   Moved → the new path; removed → the sentence rewritten or removed.
2. **What changed**: `git log --since="1 month ago" --name-only --format=` over `runtime.paths`; for each area its
   note (`runtime.docsMap`), each claim checked against the code (names, defaults, limits, "off by default").
3. **CLAUDE.md stays short**: commands, process rules, git workflow, cross-cutting rules. A working rule about one area
   is only reported, for the documentation audit. A description of one area moves to its module note, one line left;
   of the whole system, to `docs/architecture.md`. `trickster doctor --audit` checks the sizes (CLAUDE.md 8 KB at most).
4. **Skills and agents**: each names commands and files that still exist, doesn't contradict CLAUDE.md, and its
   description says only when to use it ("Use when …"). An override (`trickster doctor`) is the project's: check it
   against the core version it replaced.
5. **Fix** in one `docs/` branch from `origin/<base>`, no code change. Rerun step 1 before the PR.

Don't rewrite style or reorder text that is still right; change only what the code contradicts.
