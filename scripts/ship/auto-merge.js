// `trickster merge <pr> --auto` and `merge --train --auto` (#978): the one answer to "may this PR merge itself
// now". It needs the owner's autoMerge switch on; a PR that changes the config, a workflow or the
// permission rules (away-merge.js FORBIDDEN) is the owner's; a risky PR (the story's route, or the profile's risky review) waits by day and merges in a
// night run (the nightRun switch, which lapses by itself). It only adds refusals: the approved fact and every other gate still run.
// A plain `merge <pr>` never calls it. Tests: test/merge/auto-merge-switch.test.js.
const Switches = require("../lib/switches");

/** Throws when the autoMerge switch is off (checked first, before any repository work) */
function enabled(ctx) {
  const line = Switches.switchLine(ctx.root, "autoMerge");
  if (Switches.get(ctx.root, "autoMerge").value !== "on") throw new Error(`--auto merges nothing: autoMerge is off (${line}); the owner turns it on with trickster switch autoMerge on`);
}

/** Throws when this PR waits for the owner: it changes the config or a workflow (or its diff is unread), by day and by night; or it is risky and no night run is on (`got` is what `ready` returned) */
function mayMerge(ctx, gate, pr, got) {
  enabled(ctx); // #1256: asked again at every ask, the owner may turn the switch off while a merge waits
  let files;
  try { files = require("./ci-merge").diffOf(ctx, gate, pr); } catch (error) { throw new Error(`PR #${pr.number}: its diff was not read, so --auto leaves it for the owner (${String(error.message).split("\n")[0]})`); }
  const bad = files.filter(require("./away-merge").FORBIDDEN);
  if (bad.length) throw new Error(`PR #${pr.number} changes ${bad.join(", ")}: --auto never merges a config or workflow change, only the owner does: with their yes, trickster merge ${pr.number}`);
  const risky = got.story?.route?.path === "risky" || got.profile?.knobs?.review === "risky";
  const AM = require("./away-merge");
  const blocker = Switches.nightOn(ctx.root) && AM.blockerFix(ctx, pr);
  if (blocker) throw new Error(`PR #${pr.number} is a ship-blocker's fix (#${blocker}): during a night run its merge waits for the owner`); // #934 R8
  const asked = risky && Switches.nightOn(ctx.root) && AM.agent(ctx);
  if (asked) throw new Error(`PR #${pr.number} is risky, asked by ${asked}: a night run merges it for the main conversation only; ask from the main conversation: trickster merge ${pr.number} --auto`); // #934 R6
  if (risky && !Switches.nightOn(ctx.root)) throw new Error(`PR #${pr.number} is risky: ready, waits for the owner (${Switches.switchLine(ctx.root, "nightRun")}); trickster merge ${pr.number} merges it with the owner's yes`);
}

module.exports = { enabled, mayMerge };
