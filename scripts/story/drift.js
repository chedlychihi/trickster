// Clone-local upkeep gaps, shared by every reader. Pure: no IO, writes, clock or cache.
const { IN_FLIGHT, stageOf } = require("./stages");
const { activeOf } = require("./tracks");
const { oneLine, shortTitle } = require("./text");
const { theme } = require("./mains");
const { planned } = require("./batch");

/** One actionable gap per own story; completion repair wins, then batch admission, then triage. */
function storyDrift({ list, plan = {}, batch = list.batch, view = list.view || {} }) {
  const items = (list.items || []).filter((item) => Number.isSafeInteger(item.id) && item.id > 0);
  const byId = new Map(items.map((item) => [item.id, item]));
  const tracks = plan.unreadable ? [] : activeOf(plan);
  const found = [];
  for (const item of items) {
    if (theme(item)) continue;
    const family = new Set([item.id]);
    for (let parent = item.parent; byId.has(parent) && !family.has(parent); parent = byId.get(parent).parent) family.add(parent);
    const reopened = item.reopenedPr && item.reopenedPr === item.link?.pr;
    const merged = !reopened && (view.prs?.[item.link?.pr]?.state === "MERGED" || (item.stage === "done" && !item.resolution));
    const title = shortTitle(oneLine(String(item.title).replace(/^\s*(?:(?:feature|fix|chore|docs|other)\s*:|\[(?:feature|fix|chore|docs|other)\])\s*/i, ""), 200));
    const add = (gap, command, detail = gap) => found.push({ id: item.id, gap, command, line: `#${item.id} (${title}): ${detail}; ${command}` });
    // stageOf without a view reads the saved flags/resolution/legacy stage, never the derived merged-PR stage.
    if (merged && stageOf(item) !== "done") { add("merged-not-done", "trickster story watch --once", "merged, not done"); continue; }
    if (item.resolution || item.stage === "done") continue;
    if (!String(item.details || "").trim()) add("no-description", `trickster story set ${item.id} --details "<what and why>"`, "no description");
    const admitted = planned(batch, item);
    const exempt = item.tag === "ship-blocker" || item.kind === "hotfix"
      || (Number.isFinite(Date.parse(item.outsideBatch?.at)) && (!batch || Date.parse(item.outsideBatch.at) >= Date.parse(batch.at)));
    const working = [item.stage, item.legacyStage, item.stageLog?.at(-1)?.stage].some((stage) => IN_FLIGHT.includes(stage));
    if (working && !admitted && !exempt) {
      add("outside-batch", batch ? `trickster story batch add ${item.parent ?? item.id} --why "<reason>"` : `trickster story batch set <name> ${item.parent ?? item.id}`, "outside the batch");
      continue;
    }
    if (plan.unreadable) continue; // an unreadable plan is unknown, never proof that every story lacks a home
    const track = tracks.find((track) => track.stories.some((id) => family.has(id)));
    if (!track || track.id === "general" || track.name?.toLowerCase() === "general") {
      add(track ? "general" : "no-track", `trickster story track move ${item.id} <track>`, `${track ? "in General" : "no track"}; send to triage`);
    }
  }
  return found;
}

module.exports = { storyDrift };
