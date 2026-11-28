<!-- template: spec -->
# Bug spec: load-safe tests and probes (story #323, with #335 and #64's load part)

Bug: under the CPU cap (a game booster) or parallel lanes, fixed waits and fixed product timeouts fail: the welcome
  hook's 4 s `story orchestrate` probe (workflow-wired-in "welcome: the orchestrate check's output...", red in PR #145's
  train, 1.5 s alone), the 30 s mergeability wait that the ship lane always sits through, and fixed-time test waits
  (journey update "each under 1 s", attended-away-rules priority lane, faster-ship codex 20 s children).
Fix: a test waits for the result (polls to a deadline), never a fixed time (rule `test-quality`, Time and Load); a
  product timeout scales by a load factor the lanes set when the CPU cap is on; the 30 s wait gets an env seam.
Owner Q&A: 1 round, 29-11 (tests poll; product timeouts scale by a factor the lanes set; env seam for the 30 s wait).

## Spec values

- `TRICKSTER_LOAD_FACTOR`: a number >= 1, default 1 (unset, empty, below 1 or not a number all mean 1). Read by
  `scaled(ms, env)` in `scripts/lib/load-factor.js`: `ms` times the factor, rounded.
- The lanes set it: `runner.js` adds `TRICKSTER_LOAD_FACTOR=3` to a lane's environment when `cpuCap().capped` (the
  cap `doctor` names, `scripts/lib/cpu.js`); uncapped, it adds nothing. The scrubbed lane environment keeps a value the
  lane already has only through `env.pass`.
- Scaled timeouts: the welcome hook's `story orchestrate` probe (4000 ms; exported as `orchestrateTimeout(env)`). The
  two 4 s identity probes keep 4 s (the hook's limit is 15 s; the check scaled alone stays within it by the
  probe's own cap of 11 s: `min(scaled, 11000)`).
- `TRICKSTER_MERGEABLE_WAIT_MS`: the mergeability wait of `scripts/ship/dev-release.js`, default 30000; the refusal says
  `after <ms/1000> s`.
- Tests: the listed fixed waits become polls with a deadline that is scaled the same way; nothing proves speed by
  elapsed time.

## Test plan

- `scaled`/welcome: `orchestrateTimeout({})` is 4000; with factor 3 it is 11000 (the cap); with factor 2, 8000.
- Mergeability: a train with `FAKE_GH_MERGEABLE=2:UNKNOWN` and `TRICKSTER_MERGEABLE_WAIT_MS=1000` is refused naming
  `after 1 s`.
- Lanes: a capped check (`FAKE_CPUS=2/20`) runs its lane with `TRICKSTER_LOAD_FACTOR=3`; an uncapped one sets none.
- Test file: `test/load-safe.test.js` (lane `lib`); temp folders hold spaces and non-ASCII letters.

## Status

spec 29-11, owner Q&A 1 round. Tests first: 1210a21. Built 29-11.
