// Clone-local upkeep gaps, shared by every reader. Pure: no IO, writes, clock or cache.
const { IN_FLIGHT, stageOf } = require("./stages");
const { oneLine, shortTitle } = require("./text");
const { isAbove, blocker } = require("./one-list");

/** One actionable gap per own story; completion repair wins, then batch admission, then triage. */
function storyDrift({ list, view = list.view || {} }) {
  const items = (list.items || []).filter((item) => Number.isSafeInteger(item.id) && item.id > 0);
  const found = [];
  for (const item of items) {
    const reopened = item.reopenedPr && item.reopenedPr === item.link?.pr;
    const merged = !reopened && ((view.prs?.[item.link?.pr]?.state === "MERGED" && item.specsPr !== item.link.pr) || (item.stage === "done" && !item.resolution));
    const title = shortTitle(oneLine(String(item.title).replace(/^\s*(?:(?:feature|fix|chore|docs|other)\s*:|\[(?:feature|fix|chore|docs|other)\])\s*/i, ""), 200));
    const add = (gap, command, detail = gap) => found.push({ id: item.id, gap, command, line: `#${item.id} (${title}): ${detail}; ${command}` });
    // stageOf without a view reads the saved flags/resolution/legacy stage, never the derived merged-PR stage.
    if (merged && stageOf(item) !== "done") { add("merged-not-done", "trickster story watch --once", "merged, not done"); continue; }
    if (item.resolution || item.stage === "done") continue;
    if (!String(item.details || "").trim()) add("no-description", `trickster story set ${item.id} --details "<what and why>"`, "no description");
    const working = [item.stage, item.legacyStage, item.stageLog?.at(-1)?.stage].some((stage) => IN_FLIGHT.includes(stage));
    if (working && !isAbove(list, item) && !blocker(item)) { // worked on below the line
      add("outside-batch", `trickster story move ${item.id} above --why "<reason>"`, "below the line");
    }
  }
  return found;
}

module.exports = { storyDrift };
