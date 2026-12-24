<!-- template: spec -->
# Setup asks how trickster should work: every setting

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
| `heavySlots`, `heavy`, `priority`, `maxMemory` | 2, heavySlots, normal, 40 | the PC's load decides by itself |
| `shortLines` | 150 | needs trickster words; Careful sets it to 0 |
| `builderCheck`, `builderCheckOn` | new; the place is asked (#1260) | the place decides where the user's PC works |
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

## Rules for the builder

From the builder's read of 23-12. They fill gaps of `setup-asks.md`; where the two differ, this section decides.

| Point | Rule |
|---|---|
| Value of the project for `stories` | what `storyCap` gives without own values (here 8, from `stories.caps.inFlight`), never the profile's 6. So `few` is a change, is written and is in effect. `not in effect: stories: this project allows 8` is an example of the form only |
| Looser | judged for `refinement`, `shortLines` and Careful's `usageCap` only, each against the project's value in the same profile (`usageCap` has one value). The topic `stop` may go above the project's: the user's own choice. Fast in a project that is stricter in `normal` only does what `trickster work turbo` does today |
| `doctor --setup` | one line per key, level `note` (not shown at session start): `note own value looser than the project's: work.profiles.normal.refinement is ask, the project says always (trickster unset work.profiles.normal.refinement)`. For `usageCap` only when the own value is 75 or lower and the project's is lower still |
| `--json` | `{ profile, sets: [{ id, label, line }], topics: [{ id, label, questions: [{ id, question, options: [{ id, label, recommended, now }] }] }] }`. Sets `balanced`, `careful`, `fast`; topics `pace`, `control`, `agents`, `messages`. With a set name, `recommended` is that set's value |
| `pace` | `one` 1/3, `few` 2/6, `many` 3/8 (builders/stories). Every question also takes the id `project`: it removes the own value, and is shown only when the project's value fits no option |
| `pace` in Light or Night | alone it is refused: `Light and Night have their own number: choose a set, or trickster work normal first`. Together with a set it goes to the set's profile |
| Careful, Balanced | Careful writes the lower of 1/3 and the project's `normal` values. Balanced with 0 builders says `the main conversation builds, one job at a time` |
| `looks` | left out, and refused, only when a config exists without `ui` |
| Labels in the change list | work profile · jobs at once / stories · weekly stop · second reader of a plan · short way for text changes · better versions of a screen · model that writes the code · model that reads the code · message length · summary of what is new · clean-up after a merge |
| First and last line | without a set: `After this: <profile>, with your own <labels>`. The last line counts the 9 questions only. No change: `Nothing changes`, exit 0 |
| Balanced on an older clone | calls a new `clearProfile(root)` in `workflow-mode.js`: it unsets `trickster.work`, and `trickster.mode` only when that holds light, normal or turbo. `away`, `night` and their times stay: Away is never ended by a set |
| Clearing a key | also removes that leaf inside an own parent entry (`agents`, `agents.<kind>`, `uxFindings`); its other leaves stay, an emptied parent goes. An agent model the project does not set counts as `SHIPPED[kind].model` (`config-work.js`) |
| Two sets at once | the profile is written after the file and still inside the same lock: `cloneSettings.update` gets an `after` step. The read-back runs after the lock |
| `works as` | counts the own entries that apply to the profile in use (`work.profiles.<in use>.*`, `modes.usageCap`, `heavySlots`), asked or not; 0 prints no number. `trickster work <profile>` prints it without `ok`, `trickster work` alone does not |

### Tests, more exactly

| Test | Checks |
|---|---|
| ready-sets 2 | also: a clone with the old `trickster.mode=turbo`: Balanced reads the project's profile, Away on stays on; own `work.profiles.normal.agents` with builder opus and effort low: after Fast the model is gone, the effort stays |
| ready-sets 3 | `build=opus`: the start check asks for opus, in three profiles; `recap`, `cleanup`, `looks` are read by their scripts; `lines=project` removes the own value |
| 7 | `stories.caps.inFlight: 8` and `pace=few`: written, `storyCap` reads 6, in effect. A reader that returns another value (passed in by the test): `not in effect` with the reason, exit 1. `stop`: `saved; Claude follows it` |
| 8 | Careful and Fast at once: values and profile of the same set, never a mix |
| setup-asks 2 | `trickster work turbo` prints the same line |
| Rules | no set and no option writes a looser `refinement` or `shortLines` than the project's in that profile, Careful no higher `usageCap`; a name in the silent list that the registry no longer has is fine |

### More files

- Code: `scripts/work/cli.js` (the new line of value 6), `scripts/lib/workflow-mode.js` (`clearProfile`).
- Old tests, all `keep`: `test/unit/usage-limits.test.js`, `test/lib/session-settings-commands.test.js`, `test/lib/session-settings-guards.test.js`, `test/install/switch-part-c-setup.test.js`, `test/install/setup-install-lows.test.js`, `test/install/screen-targets-install.test.js`.

## Spec values

In `setup-asks.md`; the tables above belong to them.

## Test plan

In `setup-asks.md`; more exact rows under "Tests, more exactly" above.

## Status

See `setup-asks.md`.
