<!-- template: spec -->
# Spec: lane reuse on the GitHub fallback (follow-up of story #733)
Route: risky (a merge gate). Needs the security-reviewer's APPROVED. No config key. "not verified" items go to the Q&A.
## Spec values
No new key, file or time value. The values it relies on: the lane key inputs (lane object, `env.pass` names, Node major, platform, content fingerprint; see "What a green proves"); reuse only on an equal tree for a lane without `files`, `local-check` and the screenshot lane; audit and lint are never reused; `evidence` is true on every route (was `prGate.ci !== "github"`).

## Problem
With `prGate.ci: "github"`, a PR that touches `.github/**` or `trickster.config.json` (`ci-merge.js:43-47`, `route()`)
gets the local merge gate. That gate runs every lane it plans even when this machine holds a green for the same lane
key and content (a local check minutes earlier; the gate's own run before a base sync). About 30 minutes here.
The switch is `merge-gate.js:142`: `const evidence = gate.config.prGate.ci !== "github"; // a GitHub fallback runs
locally without checks.json proof`. It turns off `Status.keysOf`, `findGreens`, `behindPlan`'s greens, `save` and
`invalidate` (`:154`, `:176-177`, `:195`, `:210-215`).

## Why it was switched off
Only the code comment says it (commit 7ec15eb8 "wip: #653 Codex run 1", the ci-route build; `ci-route.md` and
`ci-route-reuse.md` are silent). Read: on the github route the cheap ship gate runs no lanes and CI proves them, so
`checks.json` holds no proof of the PR's lanes. Whether a concrete hole was found: not verified (no spec, PR text or
review in git history names one).

## Does the reason hold? No.
`checks.json` is clone-local (`status.js:12`, in `ctx.trust`, outside any PR checkout). A row is written only by
`Status.save` after a gate or check ran the lane. A subagent write to it is refused by fact-guard
(`faster-stories.md:83`, `faster-stories-part5.md:155`). A PR cannot forge a row: its code runs only inside lanes
(not verified: that no lane process can write `ctx.trust`; the local route has the same exposure today). A missing row
is harmless: no key means the lane runs.

## What a green proves
`laneKey` (`status.js:19-23`) = sha256 of the lane object (name, command, files, testGlob, lock fields), `env.pass`
names, Node major, platform, and the lane's content fingerprint (`cache.js:12-17`: command, testGlob, contents of the
files its globs match plus package manifests; version fields blanked; tracked `.env*` by blob id). Files outside the
lane's globs are not in the key. A lane without `files`, `local-check` and the screenshot lane reuse only on an equal
tree (`status.js:51`). A fallback-selected lane runs unless this clone holds a green for the identical tree, as on the local route (owner
decision 06-12-2026, #737; was value 10). Lane objects come from `gate.config`, the BASE's config: a PR's edit of `trickster.config.json` cannot
change what runs; a lane whose command it changes re-runs (value 11).

## Does reuse weaken a safety gate?
- Approval: `refusal(...)` runs at `:171-174`, before `findGreens`; a revoked approval refuses a reusable lane too.
- Base's lanes versus PR's lanes: a reused green means "the base's command passed on these exact lane files": the
  same claim as the local route.
- Behind PR (#375): `behindPlan` reads exact-sha greens and follows its diff test, as on the local route.
- A saved row for a fallback PR certifies a sha in `checks.json`. Whether any github-route code reads that as CI
  proof (`parentGreen`, `ready()`, ship's pushed-check): not verified. The local route already writes such rows.

## Contract
`evidence` is true on every route; printed lines are the local route's ("reused green A of <sha>; running B", or "reused green check of <sha>" when the whole plan is covered). No new key,
file or migration. Every lane key covers `trickster.config.json` and `.github/**` (lane tests read them), on every route. Reuse: `Status.*`, `behindPlan`, no second store. Value: only changed lanes re-run.

## Touches
`scripts/ship/merge-gate.js:142` (delete the line; `evidence` becomes true, about -8 lines), `docs/specs/ci-route.md:31`
and `docs/checks.md` (one sentence each). Lanes: `ship`, `merge`.

## Test plan
`test/ci-route-merge.test.js` (fake gh, real git fixture, lane run counter), to confirm:
1. Red today: `ci: github`, PR edits `trickster.config.json`, lane A saved green at the same content: the gate runs A
   again; after: "reused green A", A not run, audit and lint still run.
2. A changed lane file runs that lane only; a revoked approval on a reusable lane still refuses.
3. Guard: a fallback-selected lane runs unless this clone holds a green for the identical tree, as on the local route (owner decision 06-12-2026, #737).
4. A red lane saves nothing and voids its key; a row with a wrong key is not reused.
5. Behind PR on the fallback: the base's overlap re-runs, the rest reuses.
6. Every lane key covers `trickster.config.json` and `.github/**`: a workflow edit outside a lane's files runs the lane again at the gate; a config or workflow edit changes `fingerprint`.

## Status
Draft 06-12. Owner decisions 06-12 (see Decisions). Audit and lint are never reused. tests first: b916b6c2
Tests go in `test/lane-reuse-guards.test.js` (merge lane): `test/ci-route-merge.test.js` would pass 260 lines.

## Out of scope
Reuse on the CI job (`ci-route-reuse.md:35`); the train; the Version commit's one gate (`version-only-second-gate.md`).
A lane process can write the trust folder (checks.json, lane-cache.json, approvals.json): a known limit, the same on the local route; it needs a sandbox or a write guard (separate story).

## Decisions
Owner, 06-12:
1. Scope: (a) evidence on for the fallback, read and write, as on the local route.
2. The "a lane can write the trust folder" gap: the security-reviewer checks in this PR whether a lane process can
   write the green records.
3. Docs: one sentence each in `ci-route.md:31` and `checks.md`.
