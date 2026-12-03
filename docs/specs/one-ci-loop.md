<!-- template: spec -->
# One CI loop (#636)

Owner decisions, night 03-12. The Windows CI matrix took about 30 minutes and failed on temp paths the local check
passes, so CI keeps one Ubuntu run and the local `trickster check` covers Windows.

## Spec values

- `.github/workflows/test.yml`: the matrix runs `ubuntu-latest` only; `timeout-minutes` is 20.
- This repo's `prGate.requiredChecks` is `["test (ubuntu-latest)"]`: a merge waits for that run.
- New optional config key `runtime.shortTemp` (boolean, default false). On win32, when true,
  `trickster check`'s lanes (and its custom local check) run with `TEMP` and `TMP` set to the 8.3 short form of the temp
  folder, read through `cmd /d /s /c for %A in ("<dir>") do @echo %~sA` (an argument array, no shell string). A folder
  with no short name keeps its long path and prints one note line. Off win32 the key does nothing.
- An optional key with a default needs no migration step (`scripts/lib/migrations.js` is unchanged).
- Code: `scripts/lanes/short-temp.js`, wired in `scripts/lanes/check.js`. The merge gate's own lane runs are not changed.

## Test plan

`test/short-temp.test.js`: config accepts true and false and refuses a non-boolean; the win32 lane env gets the short
path (compared through `fs.realpathSync.native`; skipped off win32); shortTemp off leaves the env unchanged; test.yml
has no windows-latest and the repo config requires `test (ubuntu-latest)`.

## Status

Built on `fix/a-636-one-ci-loop` after tests-first commit `44971e8`. This repo cannot set `shortTemp: true` yet: the
installed plugin's config check refuses an unknown key. One line in `trickster.config.json` after the plugin update.
