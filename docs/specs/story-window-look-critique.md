<!-- template: spec -->
# Critique: story window look (#1020)

- 1 taken: the stage decides `now` and facts only add times; the stage-to-step table and "not recorded" for fact-less earlier steps → value 1.
- 2 taken: sent back = the latest CHANGES run later than the latest non-carried, non-forced `approved` → value 1.
- 3 taken: the read-only line stays in `Story.jsx`, a pinned strip shown whenever off or `state.age` → value 9.
- 4 taken: Story tab by default; a save opens tab Story; empty tabs say one line; count 0 pills → value 5.
- 5 taken: `docs.pr = { number, url | null }` built by the server from the GitHub remote, tested without a remote and with a `javascript:` value → value 6.
- 6 taken: History facts by kind allowlist, newest 50, deduped against the log, tested with 200 facts → value 7.
- 7 taken: the old tests that must click a tab are named in Touches; the unit lane gets the new rules file.
- 8 taken: `Pipeline` and `Head` stay in `story/` until #1015 reuses them; the stale `titleOf` overlap line dropped → value 8.
Owner (19-12): Life kept below the pipeline → value 4; the Now card replaces the box → values 1-2; the answer pinned on every tab
→ value 3; Documents also shows the spec text, read-only → value 6, Threat model.
Security spec pass (19-12), all taken:
- 9 taken: no new reader or route: the window reads `/api/reports/spec/<name>?text` (`readReport`, `reports.js:53`) → Threat model, value 6.
- 10 taken: `SPEC_FILE` accepts `..\` and `a.md:b.md` (NTFS stream); `readReport` refuses both; both in the bug classes and tests.
- 11 taken: the shared 200 KB cut with `truncated`; the 300 KB test expects the cut → value 6, Test plan.
- 12 taken: the checkout read is the server's root (`mainCheckout`, `server.js:126`), as `/api/reports/spec` → Threat model.
- 13 taken: `docs.pr.url` only for a `/^\d+$/` number and a found GitHub repo; `1/../../x` gives no link → value 6, Test plan.
Target (owner confirmed 19-12, 7465bedd), taken: 720 px window → value 4; one Now card with pipeline, Who has it, Time, You and Next,
step times on hover → values 1-2; amber Needs you card capped at 25% → value 3; no count on tab Story, the green What changed card on a
Done story → value 5; Life with today's display → value 4; the header shape on every card → value 8. Declined from the drawing: the
Done, Building and Waiting badges on Done when and Steps rows and the chips on Steps (no data) → Alternatives and non-goals.
Draft read: ux-reviewer 19-12 at 6242e0ad, APPROVED with fixes, taken: a running agent or job wins the Build bar and Who has it, else
amber → values 1-2; sent back marks Review red though target 1 draws it grey → value 1; the keep-list (Last check fold, tag, agent and
risky chips, queued-answer status with Undo, pinned footer) → values 3-5, Alternatives and non-goals.
Owner: agreed 19-12, values 55a6bb1d, main 220c13354
