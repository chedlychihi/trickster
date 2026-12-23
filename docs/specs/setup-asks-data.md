<!-- template: spec -->
# Setup asks how trickster should work: every setting (#1211)

Belongs to `setup-asks.md`. Read from the code on 23-12. Keys without a prefix are `work.profiles.<name>.<key>`.
A setting gets a question only when a user can judge it without knowing the code.

## Asked (11 settings, 9 questions)

| Setting | Question | Shipped value (normal) |
|---|---|---|
| `builders`, `stories` | `pace` | 2, 6 |
| `modes.usageCap` | `stop` | 85 |
| `refinement` | `refine` | ask |
| `uxFindings.proposals` | `looks` | 3 |
| `agents.builder.model`, `agents.test-writer.model` | `build` | sonnet |
| `agents.card-reviewer.model` | `review` | sonnet |
| `messageLines` | `lines` | 6 |
| `recap` | `recap` | auto |
| `cleanup` | `cleanup` | on |

## Silent: a clone can set them with `trickster set`

| Setting | Shipped value | Why no question |
|---|---|---|
| `specReady`, `specCases`, `staleSpecs` | block (`light` warns on the first two) | gate |
| `uxFindings.rounds` | 1 | gate (0 switches a merge check off) |
| `refinement: never`, `builderCheck: none` or `related` | not used by day | gate (looser) |
| `docs.growth`, `docs.sizes`, `docs.fold` | block, 6 to 15 KB, on | team |
| `codexNever`, `codexPromptPaths` | screen, prompts, risky | risk |
| `codexReviews` | none | risk |
| `agents.security-reviewer`, `spec-reviewer`, `ux-reviewer` | opus, medium | review quality |
| `agents.<other kinds>`, `effort`, `most` | as shipped | technical |
| `heavySlots`, `heavy`, `priority` | 2, heavySlots, normal | the PC's load decides by itself |
| `shortLines` | 150 | needs trickster words; Careful sets it to 0 |
| `builderCheck`, `builderCheckOn` | new, pc | GitHub runs the rest; the second does nothing beside `new` |
| `waitDays` | 7 | minor |
| `partItems` | 4 | technical |
| `quietMinutes` | 10 | technical |
| `lessonMin` | 2 | technical |
| `archiveDays` | 14 | technical |
| `chatTitles` | off | minor |
| `handoffDir` | `.trickster/handoffs` | technical |
| `until` | 12:00 | old (`night` profile only; a night run names its time) |
| `triage`, `planOrder`, `prepareMinutes`, `planSize`, `weeklyCap` | on, track, 180, 3, 85 | no effect once #1192 is merged; then removed |

## Silent: set in another way

| Setting | How | Why no question |
|---|---|---|
| Auto merge (`autoMerge`), night run (`nightRun`) | the user types it in chat | owner only; named in one line |
| `localGate`, `approvalCarry`, `behindOk` | the user types it | owner only, gate |
| `dashboardStart` | the user types it | owner only |
| Away | `trickster work --away` | per occasion |
| `light` | `trickster work light` | per occasion (busy PC, low limit) |
| Check profile, proof, CI shape | `trickster profile`, setup step 2 | asked there |
| Status line, `trickster` on the PATH, rtk, allow rules | setup steps 3, 6, 10, 11 | asked there |
| Branches, lanes, merge, `ui`, `codex.enabled`, `work.default`, `work.awayMerge` and the rest of `trickster.config.json` | a pull request | team |

## Old tests

| Test file | Do | What, or into which test | Part |
|---|---|---|---|
| `test/lib/session-settings.test.js` | keep | single `set`, `unset`, `--reset` answer as today | A |
| `test/lib/session-settings-readers.test.js` | keep | one value in one profile prints as today | A |
| `test/lib/session-settings-rules.test.js` | keep | the permission prompt covers `--ready` | A |
| `test/unit/work-profiles.test.js` | keep | defaults and `trickster work` stay | A |
| `test/install/setup-sweep.test.js` | keep | two rounds, 90 lines, end question | B |
| `test/install/setup.test.js` | keep | `doctor --setup` finds its lines by text | B |
| `test/docs/phase4b-docs.test.js` | keep | descriptions start with "Use when" | B |
