<!-- template: spec v3 -->
# Move the CI pin to dev.212 (#853)

Goal: the CI workflow of this repo runs the pinned trickster copy at a dev tag. The pin (dev.204) reads config format 12 only, so
a PR that migrates this repo's config to format 13 (PR 375, #813) fails CI at `approve --all` with "config format newer than
this package knows (12)". The pin moves to dev.212 (tag v0.1.4-dev.212, commit d6d953099881f26425aae940ae0a09451416a5bf),
which reads 13.

## Spec values

1. The checkout `ref:` and the `rev-parse HEAD` check line in `.github/workflows/trickster-ci.yml` name the full commit of
   v0.1.4-dev.212; no other line changes.
2. The tag is read from this clone; a moved tag is refused by `trickster update` as before (this chore does not touch the update).
3. #846 (updates without a chore PR) replaces the per-update pin move with a thin fixed workflow; this chore is the last one of its kind.

## Touches

`.github/workflows/trickster-ci.yml`, `docs/specs/ci-pin-dev-217.md`.

## Alternatives and non-goals

- Wait for #846 (no pin in the file): PR 375 and every format-13 PR stay red until then.
- Not in scope: any change to the update command, the config, or the plugin settings.

## Design probe

Uncovered: a later format move (14, #813) needs the pin to reach a tag that reads 14; until #846 lands, that is one more pin move.
General form: the workflow reads channel and minVersion and fetches the tag at run time, so no pin sits in the file (#846).
Wins: PR 375 and every format-13 PR pass `approve --all` in CI.
Cost: two lines and this spec; one more chore PR of the kind #846 removes.
Changeability: reverting is the same two lines back to the old commit.

## Rollout

No key, no migration; the next CI run of any PR uses the new pin.

## Contract

CI runs the tag's commit exactly (the `rev-parse HEAD` check line stops the job on any other commit).
Threat model: a sloppy agent. Bug classes: a wrong or moved commit; a pin that cannot read the repo's config.

## Test plan

- The PR's own CI run: the pin check line passes; `approve --all` reads the format-12 config with dev.212; the lanes run.
- After it merges, PR 375 re-runs CI with its format-13 config and passes `approve --all`.

## Status

Built: two lines. Not yet run on GitHub.
