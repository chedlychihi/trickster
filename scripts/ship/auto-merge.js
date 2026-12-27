// `trickster merge <pr> --auto` and `merge --train --auto` (#978): the one answer to "may this PR merge itself
// now". It needs the owner's autoMerge switch on; a PR that changes the config, a workflow or the
// permission rules (away-merge.js FORBIDDEN) is the owner's (#1265 value 7: an ordinary settings change is not, outside Away and a train); a risky PR (the story's route, or the profile's risky review) waits by day and merges in a
// night run (the nightRun switch, which lapses by itself) or, by day outside Away, with the riskyMerge switch (value 8). It only adds refusals: the approved fact and every other gate still run.
// A plain `merge <pr>` never calls it. Tests: test/merge/auto-merge-switch.test.js.
const Switches = require("../lib/switches");

/** Throws when the autoMerge switch is off (checked first, before any repository work) */
function enabled(ctx) {
  const line = Switches.switchLine(ctx.root, "autoMerge");
  if (Switches.get(ctx.root, "autoMerge").value !== "on") throw require("./away-merge").owners(`--auto merges nothing: autoMerge is off (${line}); the owner turns it on with trickster switch autoMerge on`);
}

/** When a risky PR merges by itself: a night run, or by day and outside Away with riskyMerge; `next` asks this too */
function riskyTimes(ctx) {
  const night = Switches.nightOn(ctx.root);
  return { night, day: !night && Switches.get(ctx.root, "riskyMerge").value === "on" && !require("./away-merge").away(ctx) }; // #1265 value 8
}

/** "auto merge on" leaves risky work waiting for a second switch (#1328 value 11): riskyMerge off, no night run, not Away */
const riskyWaits = (ctx) => Switches.get(ctx.root, "riskyMerge").value === "off" && !Switches.nightOn(ctx.root) && !require("./away-merge").away(ctx);

/** The last line of the answer to "auto merge on" (chat and `trickster switch`), else null */
const riskyNote = (ctx, name, to) => (name === "autoMerge" && to === "on" && riskyWaits(ctx)
  ? 'Risky PRs still wait for you: type "risky merge on" to allow those too.' : null);

/** Throws when this PR waits for the owner: it changes the config or a workflow (or its diff is unread), by day and by night; or it is risky and neither a night run nor riskyMerge lets it (`got` is what `ready` returned) */
function mayMerge(ctx, gate, pr, got, { train = false } = {}) {
  enabled(ctx); // #1256: asked again at every ask, the owner may turn the switch off while a merge waits
  let files;
  try { files = require("./ci-merge").diffOf(ctx, gate, pr); } catch (error) { throw require("./away-merge").owners(`PR #${pr.number}: its diff was not read, so --auto leaves it for the owner (${String(error.message).split("\n")[0]})`); }
  const AM = require("./away-merge"), SD = require("./settings-diff");
  let bad = files.filter(AM.FORBIDDEN);
  // #1265 value 7: the one exception to FORBIDDEN sits here
  if (!train && !AM.away(ctx) && bad.includes(SD.FILE) && require("../story/route").riskyHit([SD.FILE], gate.config, ctx.root, { settings: true }) === null
    && SD.sinceFork(ctx.root, require("../lib/branches").remoteBase(pr.baseRefName || gate.config.branches.base), String(pr.headRefOid))) bad = bad.filter((file) => file !== SD.FILE);
  if (bad.length) throw AM.owners(`PR #${pr.number} changes ${bad.join(", ")}: --auto never merges a config or workflow change, only the owner does: with their yes, trickster merge ${pr.number}${got.story?.repair && require("./main-red").repairOf(got.store, got.story, String(pr.headRefOid), pr.number) === "new" ? "; main is held for it" : ""}`);
  const risky = got.story?.route?.path === "risky" || got.profile?.knobs?.review === "risky";
  const { night, day } = riskyTimes(ctx);
  const blocker = (night || (risky && day)) && AM.blockerFix(ctx, pr);
  if (blocker) throw AM.owners(`PR #${pr.number} is a ship-blocker's fix (#${blocker}): ${night ? "during a night run " : ""}its merge waits for the owner`); // #934 R8
  const asked = risky && (night || day) && (!ctx.ownStart || AM.away(ctx)) && AM.agent(ctx); // #1289: trickster's own start is the main conversation's, never in Away
  if (asked) throw new Error(`PR #${pr.number} is risky, asked by ${asked}: ${night ? "a night run" : "riskyMerge"} merges it for the main conversation only; ask from the main conversation: trickster merge ${pr.number} --auto`); // #934 R6
  if (risky && !night && !day) throw Object.assign(new Error(`PR #${pr.number} is risky: ready, waits for the owner (${Switches.switchLine(ctx.root, "nightRun")}; ${Switches.switchLine(ctx.root, "riskyMerge")}); trickster merge ${pr.number} merges it with the owner's yes${riskyWaits(ctx) ? '. Risky work is a second switch that only you can allow: type "risky merge on".' : ""}`), { risky: true, owner: true });
}

module.exports = { enabled, mayMerge, riskyTimes, riskyNote };
