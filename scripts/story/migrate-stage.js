// Format 8, Fix 7 (docs/specs/workflow-simplify-part2.md "Migration"): `inbox` and `hold` become flags, `done` a resolution
// when none exists, every other stored stage is dropped; the stage log moves to <state>/stage-log.jsonl (kept 30 days);
// `factsDecided`, `closedBy`, `merge`, `readyAt` and `agentAt` leave the stories. The first view.json is written from gh (and
// git), or, with no gh, from each story's old stage so no story shows `todo?` after an update.
const fs = require("node:fs");
const path = require("node:path");
const DAY = 86400000;
const OLD = ["stage", "stageLog", "factsDecided", "closedBy", "merge", "readyAt", "agentAt"];
// an old stage as a row of the first view (no gh): the derived stage the story reads until the watcher's first tick
const ROW = { spec: "doing", tests: "doing", building: "doing", checks: "doing", look: "merge", merge: "merge" };

function migrateStage(raw, ctx) {
  const rows = {};
  const log = [];
  const items = raw.items.map((original) => {
    const item = { ...original };
    const { resolution } = require("./management");
    if (original.stage === "inbox") item.inbox = true;
    else if (original.stage === "hold") item.hold = original.hold || { reason: "on hold (kept from before the stages were derived)" };
    else if (original.stage === "done" && !item.resolution) {
      const merged = original.closedBy?.by === "merge" || Boolean(original.merge);
      const pr = original.closedBy?.pr ?? original.merge?.pr ?? original.link?.pr;
      item.resolution = { ...resolution("done", pr ? { pr } : {}, original.closedBy?.by === "merge" ? "trickster" : original.closedBy?.by || "trickster", Date.parse(original.doneAt) || ctx.now), ...(merged ? { merged: true } : {}) };
    } else if (ROW[original.stage]) rows[original.id] = ROW[original.stage];
    for (const entry of original.stageLog || []) if (ctx.now - Date.parse(entry.at) <= 30 * DAY) log.push({ story: original.id, ...entry });
    for (const key of OLD) delete item[key];
    return item;
  });
  ctx.stageLog = log;
  ctx.rows = rows;
  return { ...raw, items };
}

/** stage-log.jsonl appended with the moved entries (the journal restores it when the migration fails) */
function writeStageLog(ctx) {
  if (!ctx.stageLog.length) return;
  const file = path.join(ctx.dir, "stage-log.jsonl");
  const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  fs.writeFileSync(file, before + ctx.stageLog.map((line) => `${JSON.stringify(line)}\n`).join(""));
}

/** The first view.json: what gh and git say now, else each story's old stage as its row */
function writeFirstView(list, ctx) {
  const View = require("./view");
  const root = require("../lib/main-checkout").mainCheckout(ctx.dir) || path.dirname(ctx.dir);
  let base = "main";
  try { base = JSON.parse(fs.readFileSync(path.join(root, "trickster.config.json"), "utf8"))?.branches?.base || base; } catch { base = "main"; /* default base */ }
  const seen = View.observe({ root, items: list.items, base, now: ctx.now });
  if (seen) { View.writeView(ctx.dir, seen); return; }
  View.writeView(ctx.dir, { at: ctx.at, prs: {}, branches: {}, stages: ctx.rows });
}

module.exports = { migrateStage, writeStageLog, writeFirstView };
