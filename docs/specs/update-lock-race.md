<!-- template: spec -->
# Fix spec: an update that fails halfway never blocks the clone (story #429)

## Problem
`trickster update` after a merge moves the plugin first, then saves the pinned copy. Its backup (`scripts/install/backup.js`,
`backUp`) copies every entry of the state folder, short-lived lock files included. When the dashboard's story watch releases
`stories.json.lock` between the listing and the copy, the copy throws ENOENT and the update stops. Seen twice on 12-12
(`ENOENT … lstat '…\.trickster\stories.json.lock'`). The plugin is then newer than the pinned copy, and `hooks/pinned.js`
refuses every commit and push ("versions differ") until someone runs the update again.

## Decision (owner, 12-12)
- The backup skips lock files and whatever vanishes while it copies.
- The update retries a passing file error, at most 3 attempts.
- If it still fails, the hooks run the old verified copy, so commits and pushes work; the next session's update finishes it.
  The plugin is never reinstalled at the old version.

## Spec values
1. `backUp` and `restore` ignore top-level state entries ending in `.lock`: never copied, never removed, never put back.
2. An entry that vanishes during `backUp` (ENOENT on it or inside it) is skipped. Any other error still stops the update.
   A link is still refused.
3. The update makes at most 3 attempts, 1 s apart, only for ENOENT, EBUSY, EPERM, EACCES or a "is locked by pid" error.
   Each attempt starts from the restored state. A refusal (a moved tag, differing files, an invalid config) is never retried.
4. Each retry prints one line: `update attempt <n> of 3 failed: <message>; trying again`.
5. In a clone whose config names no exact version, a plugin newer than the pin runs the pinned copy when that copy passes its
   SHA check and reads the config and state formats. `inspect` returns `{ dir, pin, sha, behind: <plugin version> }`.
6. Such a session says once: `trickster: the update to <plugin version> did not finish; the hooks run <pin>. Type
   /trickster:update`. It is a notice, never a refusal.
7. Unchanged refusals: a config that names an exact version, a missing or changed copy, a copy whose package version is not
   the pin, a pin below `minVersion`, a config or state format newer than the copy reads.
8. `trickster merge` prints the update's failure reason on the same line as `Update of this clone to <version> failed`.

## Test plan
1. Values 1 and 2 (unit, `backUp`/`restore`): a state folder with `stories.json.lock`: the backup has none, and `restore`
   leaves a live lock in place. An entry removed between listing and copy: the backup succeeds without it. EACCES: it throws.
2. Values 3 and 4: an injected step that throws ENOENT once, then works: exit 0, one retry line. It throws 3 times: exit 1,
   the old copy and state are back. A refusal: one attempt.
3. Values 5 and 6: plugin dev.N+1, pin dev.N, good copy: a guarded commit passes through the copy's hooks; the notice shows
   once per session.
4. Value 7: one row per unchanged refusal, each still exit 2 on `git commit`.
5. Value 8: a failing update after a merge names its reason on that line; the merge still exits 0.

## Reuse
Extends `backup.js:stateEntries`, `pinned.js:inspect` (the `reload` branch is the same rule for an older plugin) and
`latest.js:afterMerge`.

## Non-goals
Reinstalling the old plugin; locking the whole state folder during an update.

## Status
agreed 12-12. tests first: the branch commit "Tests first: an update that fails halfway never blocks the clone (#429) (failing)".
Built 12-12: `copyTree` `skipGone` (`artifacts.js`), `backup.js`, `updateRetrying` (`update.js`), `inspect` `behind` and `TRICKSTER_BEHIND` (`pinned.js`),
`pluginLine` (`guided-collab.js`), the reason through `failed` (`plugin-update.js`, `latest.js`). Left: the first real run, the update after this merge.
