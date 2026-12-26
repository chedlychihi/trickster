<!-- template: spec -->
# Specs stay true on the way (#1306): measured

## Measured (26-12, this repository)

| Question | Result | What it says |
|---|---|---|
| Spec files | 373 in `docs/specs/` (17 are `-data` files), 4.2 MB | 27 % of the bytes are `## Spec values` |
| Read again more than 1 day after merge | 234 of 363 specs, 3,984 reads | mostly by agents (builder 1,174; main 511) |
| Read again more than 7 days after merge | 146 of 221 specs, 1,630 reads | use goes on |
| Older spec changed by hand later | `## Spec values` lines rewritten or removed in 55 of 358; 61 specs have a replaces or supersedes line | people already carry changes over, sometimes |
| Named code or rule files that are gone | 87 of 637 | some text is stale; some files may never have been built |
| Hand sample, one spec (`new-dashboard.md`, 15 values) | 2 stale: value 13 (`/new` beside the old pages), value 10 (reduce motion; now a switch) | one spec is no rate |
| Last 20 story merges | 15 touched a rule or an older spec; 14 a rule, skill, agent or rules doc | rules are already updated by hand |
| Board area | 9 of the last 100 merges changed `scripts/dashboard/*.js` without `dashboard-src/board/` | the page must cover the server files too |
| `docs/features/` today | 5 notes, none with a `Covers:` line | no living page exists yet |

Limits: reads are counts from the session records since 25-11; a later reopen of the same story counts too. Whether a stale line misled anyone was not measured.

Not worth building: code for the just-in-time check (it exists for agreed specs), split code (the 15 KB limit already asks).
