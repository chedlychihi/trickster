// Merging while away (#813 values 8-10). `work.awayMerge` (any, train, none; read from the base's
// config only, an unknown value counts as none) says what may merge while away. A merge also needs the autoMerge switch
// (set by the owner, #978), the main conversation, an approved fact at the PR head (merge and train ask `ready` for it) and a
// PR that changes neither trickster.config.json nor .github/** and fixes no ship-blocker or hotfix story (#1095). After away's time ran out every merge waits for the owner.
// Tests: test/merge/away-merge.test.js.
const WM = require("../lib/workflow-mode");

const FORBIDDEN = (file) => /^\.github\//i.test(file) || /^trickster\.config\.json$/i.test(file);
const away = (ctx) => WM.currentMode(ctx.root, ctx.config) === "Away";

/** The agent that runs this merge (its name), or null for the main conversation */
function agent(ctx) {
  if (process.env.TRICKSTER_AGENT) return process.env.TRICKSTER_AGENT;
  try { return require("../story/call-log").callerAgent(require("../lib/main-checkout").stateDir(ctx.root, { config: ctx.config }), Date.now(), ["merge"]); } catch { return null; }
}

/** Why a merge waits (kind: "single" | "train"), or null; gate.config is the base's */
function hold(ctx, gate, kind) {
  const held = WM.awayHold(ctx.root, ctx.config, "merge"); // away on, or its time ran out unseen
  if (!held || !away(ctx)) return held;
  const mode = gate.config.work?.awayMerge;
  if (!["any", "train"].includes(mode) || (mode === "train" && kind === "single")) return held;
  if (require("../lib/switches").get(ctx.root, "autoMerge").value !== "on") return `Away merges only with the autoMerge switch on (the owner's: type "auto merge on" in chat). ${held}`;
  if (agent(ctx)) return "Away's merges are the main conversation's: a subagent never merges while away";
  return null;
}

/** A PR a merge while away leaves out: it changes the config or a workflow, its diff cannot be read, or it fixes a ship-blocker (#1095) */
function screen(ctx, gate, pr) {
  let files;
  try { files = require("./ci-merge").diffOf(ctx, gate, pr); } catch (error) { throw new Error(`PR #${pr.number}: its diff was not read, so away leaves it for the owner (${String(error.message).split("\n")[0]})`); }
  const bad = files.filter(FORBIDDEN);
  if (bad.length) throw new Error(`PR #${pr.number} changes ${bad.join(", ")}: while away only the owner merges a config or workflow change`);
  const { store, story } = require("./story").linkedStory(ctx.root, ctx.config, { number: pr.number, branch: pr.headRefName, title: pr.title });
  const main = story?.parent && store.read().items.find((one) => one.id === story.parent);
  if (story && [story, main].some((one) => one && require("../story/batch").blocker(one))) throw new Error(`PR #${pr.number} is a ship-blocker's fix (#${story.id}): while away its merge waits for the owner`);
}

/** First thing of a merge: away's time ran out unseen holds, before any repository work (away on is judged later, with the base's config) */
function early(ctx) {
  const held = away(ctx) ? null : hold(ctx, null, "single");
  if (held) throw new Error(held);
}

/** Before a merge: throws when it waits; true while away is on (the caller then asks for the approved fact); `pr`: also screens its files */
function guard(ctx, gate, kind, pr) {
  const held = hold(ctx, gate, kind);
  if (held) throw new Error(held);
  const on = away(ctx);
  if (on && pr) screen(ctx, gate, pr);
  return on;
}

module.exports = { agent, early, guard, screen, hold, away, FORBIDDEN };
