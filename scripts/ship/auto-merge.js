// `trickster merge <pr> --auto` and `merge --train --auto` (#978, docs/specs/auto-merge-setting.md): the one answer to "may this PR merge itself
// now". It needs the owner's autoMerge switch on; a risky PR (the story's route, or the profile's risky review) waits by day and merges in a
// night run (the nightRun switch, which lapses by itself). It only adds refusals: the approved fact and every other gate still run.
// A plain `merge <pr>` never calls it. Tests: test/journeys/auto-merge-switch.test.js.
const Switches = require("../lib/switches");

/** Throws when the autoMerge switch is off (checked first, before any repository work) */
function enabled(ctx) {
  const line = Switches.switchLine(ctx.root, "autoMerge");
  if (Switches.get(ctx.root, "autoMerge").value !== "on") throw new Error(`--auto merges nothing: autoMerge is off (${line}); the owner turns it on with trickster switch autoMerge on`);
}

/** Throws when this PR waits for the owner: risky, and no night run (`got` is what `ready` returned) */
function mayMerge(ctx, pr, got) {
  const risky = got.story?.route?.path === "risky" || got.profile?.knobs?.review === "risky";
  if (risky && !Switches.nightOn(ctx.root)) throw new Error(`PR #${pr.number} is risky: ready, waits for the owner (${Switches.switchLine(ctx.root, "nightRun")}); trickster merge ${pr.number} merges it with the owner's yes`);
}

module.exports = { enabled, mayMerge };
