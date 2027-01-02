// `trickster merge <pr> --auto` (#978): the one answer to "may this PR merge itself
// now". It needs the owner's autoMerge switch on; a PR that changes the config, a workflow or the
// permission rules (away-merge.js FORBIDDEN) is the owner's (#1265 value 7: an ordinary settings change is not, outside Away).
// A reviewed, green risky PR merges by itself too, away or at the PC (#1491 value 8). It only adds refusals: the approved
// fact and every other gate still run. A plain `merge <pr>` never calls it. Tests: test/merge/auto-merge-switch.test.js.
const Switches = require("../lib/switches");

/** Throws when the autoMerge switch is off (checked first, before any repository work) */
function enabled(ctx) {
  const line = Switches.switchLine(ctx.root, "autoMerge");
  if (Switches.get(ctx.root, "autoMerge").value !== "on") throw require("./away-merge").owners(`--auto merges nothing: autoMerge is off (${line}); the owner turns it on with trickster switch autoMerge on`);
}

/** The last line of the answer to "auto merge on" (chat and `trickster switch`), else null */
const riskyNote = (ctx, name, to) => (name === "autoMerge" && to === "on" ? "Risky PRs merge by themselves too." : null);

/** Throws when this PR waits for the owner: it changes the config or a workflow (or its diff is unread), at the PC and away; a ship-blocker's fix while away (a risky one at the PC too); an agent's ask for a risky PR (`got` is what `ready` returned) */
function mayMerge(ctx, gate, pr, got) {
  enabled(ctx); // #1256: asked again at every ask, the owner may turn the switch off while a merge waits
  let files;
  try { files = require("./ci-merge").diffOf(ctx, gate, pr); } catch (error) { throw require("./away-merge").owners(`PR #${pr.number}: its diff was not read, so --auto leaves it for the owner (${String(error.message).split("\n")[0]})`); }
  const AM = require("./away-merge"), SD = require("./settings-diff");
  let bad = files.filter(AM.FORBIDDEN);
  // #1265 value 7: the one exception to FORBIDDEN sits here
  if (!AM.away(ctx) && bad.includes(SD.FILE) && require("../story/route").riskyHit([SD.FILE], gate.config, ctx.root, { settings: true }) === null
    && SD.sinceFork(ctx.root, require("../lib/branches").remoteBase(pr.baseRefName || gate.config.branches.base), String(pr.headRefOid))) bad = bad.filter((file) => file !== SD.FILE);
  if (bad.length) throw AM.owners(`PR #${pr.number} changes ${bad.join(", ")}: --auto never merges a config or workflow change, only the owner does: with their yes, trickster merge ${pr.number}${got.story?.repair && require("./main-red").repairOf(got.store, got.story, String(pr.headRefOid), pr.number) === "new" ? "; main is held for it" : ""}`);
  const risky = got.story?.route?.path === "risky" || got.profile?.knobs?.review === "risky";
  const away = AM.away(ctx);
  const blocker = (away || risky) && AM.blockerFix(ctx, pr);
  if (blocker) throw AM.owners(`PR #${pr.number} is a ship-blocker's fix (#${blocker}): ${away ? "while away " : ""}its merge waits for the owner`); // #934 R8
  const asked = risky && !ctx.ownStart && AM.agent(ctx); // #1289: trickster's own start is the main conversation's
  if (asked) throw new Error(`PR #${pr.number} is risky, asked by ${asked}: it merges by itself for the main conversation only; ask from the main conversation: trickster merge ${pr.number} --auto`); // #934 R6
}

module.exports = { enabled, mayMerge, riskyNote };
