// A typed move of a story (docs/specs/workflow-simplify-part2.md Fix 7): the stage is derived (stageOf), so a move only sets
// or clears a flag (inbox, hold) or a resolution (done); `todo` clears all three. Pure: store.js saves.
// Tests: test/phase3-stories.test.js, test/journeys/derived-stage.test.js.
const { iso } = require("./text");

/** The story moved to inbox | hold | done | todo: its flags and resolution set or cleared (`why`: the hold's reason) */
function moveTo(item, stage, { now, by = "claude", why = "" } = {}) {
  if (stage === item.stage) return item;
  const { resolution } = require("./management");
  const { inbox, hold, resolution: old, doneAt, filedInBatch, freed, ...rest } = item; // freed: the mark of a hold that ended by itself (waits.js) goes with any move // the one clearing point for an Inbox exit (the other: Batch done)
  const next = { ...rest, stage, doneAt: null };
  if (stage === "inbox" && filedInBatch) next.filedInBatch = true;
  if (stage === "inbox") next.inbox = true;
  else if (stage === "hold") next.hold = { reason: String(why || "on hold").slice(0, 200) };
  else if (stage === "done") Object.assign(next, { doneAt: iso(now), resolution: old || resolution("done", item.link?.pr ? { pr: item.link.pr } : {}, by, now), needs: null, agent: null });
  return next;
}

/** A Done story over stories.doneDays old (its doneAt, else its resolution's time): out of the lists, kept in the store (Spec values 5) */
function oldDone(item, config, now = Date.now()) {
  const at = Date.parse(item.doneAt || item.resolution?.at || "");
  return item.stage === "done" && Number.isFinite(at) && now - at > (config?.stories?.doneDays ?? 14) * 86400000;
}

module.exports = { moveTo, oldDone };
