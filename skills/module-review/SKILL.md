---
name: module-review
description: Use when the owner agreed to review one module (a folder or feature area), by the module-reviewer or in conversation.
---

# Module review

Three steps, in order; the owner decides every review, nothing starts on a schedule.

1. Map: the module's files and sizes, entry points, who calls it, what it calls, its tests, and its recent churn
   (`git log --since=90.days --oneline -- <path>`). One screen, no opinions yet.
2. Prove: each claim of trouble (a duplicate, a dead path, a missing test, a hidden coupling, a slow or fragile spot) needs
   proof: a command run or a quoted `file:line`. No claim without proof; drop what cannot be shown.
3. Rank: the proven findings by cost to fix and risk of leaving it; the top 5 are reported, each with its proof, a fix size
   (small, medium, large) and what it unblocks.

Report the top 5 to the owner; each one they accept becomes a story idea (`story idea`), never a step on a
running story. Findings below the top 5 stay in the hand-off file.
