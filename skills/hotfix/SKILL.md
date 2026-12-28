---
name: hotfix
description: "Fix a live bug right now."
disable-model-invocation: true
---

# Hotfix

1. The user's report is the first round: record it (`story log <id> --kind decision --first-round --source "<their words>" "<what>"`), then ask the assess question.
   Then, only where skill `orchestrate`, `notice.md`, "Small fix" asks for one, a short spec and one Q&A round (rule `feature-spec`).
2. `git fetch origin`, then a `fix/` branch from `origin/<live>` (`branches.live` of the config) in its own worktree
   (skill `worktree`); never work on a protected branch itself.
3. The failing regression test first (its commit "Tests first: …"; another subject form: rule `feature-spec`), then fix the cause.
4. Ship it into the live branch (skill `ship-a-branch`, by hand until phase 5's ship script): merge `origin/<live>`
   in, not the base; the PR with `gh pr create --base <live> …`; the full local check, never a light one.
5. After the user's merge: merge the live branch back into the base branch by a PR, so the fix is not lost.
6. Give the user the steps to take it live and to roll back; never deploy or connect to a live system yourself.
