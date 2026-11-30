// The move log (docs/specs/switch-part-b.md Spec values 2, 3): each stageLog entry { stage, from, at, by, why, before }
// with `before` the story's stage, needs line and link as they were, so `story undo` can put its last move back by a
// forced fact; a fact's move a rule refuses stays open on the story (`refusedMove`, listed by `story log --refused`)
// and in its log until its next move. Pure: store.js saves. Tests: test/story-list-safety.test.js.
const { iso } = require("./text");
const { stageLabel } = require("./stages");

/** The story moved to a stage: its move logged with from and before, Done's close (closedBy) or its reopening */
function moveTo(item, stage, { now, by = "claude", why = "" } = {}) {
  if (stage === item.stage) return item;
  const { resolution } = require("./management");
  const before = { stage: item.stage, needs: item.needs ?? null, link: item.link ?? null };
  const { refusedMove, ...rest } = item;
  // the next move clears an open refused move and its needs line
  const needs = refusedMove && /^Move refused: /.test(item.needs || "") ? null : item.needs ?? null;
  const next = { ...rest, stage, needs, stageLog: [...(item.stageLog || []), { stage, from: item.stage, at: iso(now), by, ...(why ? { why } : {}), before }] };
  if (stage === "done") Object.assign(next, { doneAt: iso(now), closedBy: { by }, resolution: resolution("done", item.link?.pr ? { pr: item.link.pr } : {}, by, now), needs: null, agent: null, agentAt: null });
  else { Object.assign(next, { doneAt: null, closedBy: null }); delete next.resolution; }
  return next;
}

/** A refused fact's move kept open on the story and logged once (its retry at the next reconcile adds nothing) */
function refuse(previous, applied, rule, change) {
  const [kind, at] = String(change?.why || "fact").split(" ");
  const open = { rule, kind, to: change?.new ?? null, at: at || applied.touchedAt || null };
  const same = previous.refusedMove && previous.refusedMove.rule === rule && previous.refusedMove.kind === kind;
  const text = `Move refused: ${stageLabel(previous.stage)} → ${stageLabel(open.to || previous.stage)} (${kind}): ${rule}`;
  const entry = { at: open.at || iso(Date.now()), by: "trickster", type: "note", kind: "refused", text };
  return { ...previous, touchedAt: applied.touchedAt, needs: `Move refused: ${rule}`, refusedMove: same ? previous.refusedMove : open, log: same ? previous.log : [...(previous.log || []), entry] };
}

/** The open refused moves, one line each */
const refusedLines = (list) => list.items.filter((item) => item.refusedMove).map((item) => `#${item.id} ${item.title}: ${item.refusedMove.kind} → ${stageLabel(item.refusedMove.to || item.stage)} refused: ${item.refusedMove.rule}`);

/** The forced fact that puts a story's last move back → { fact, move } or a refusal naming why not */
function undoFact(item) {
  const log = item.stageLog || [];
  const move = log.at(-1);
  if (!move || log.length < 2 || move.stage !== item.stage) return { status: 409, error: `#${item.id} has no move to undo` };
  const later = Date.parse(item.updatedAt) - Date.parse(move.at);
  if (later > 0) return { status: 409, error: `#${item.id} changed after its last move (${stageLabel(move.from || log.at(-2).stage)} → ${stageLabel(move.stage)} at ${move.at}): it was changed at ${item.updatedAt}; undo refused, see story log ${item.id}` };
  const stage = move.before?.stage || move.from || log.at(-2).stage;
  const pr = move.before ? move.before.link?.pr : null;
  return { move, fact: { story: String(item.id), kind: "forced", data: { fields: { stage, ...(pr ? { pr } : {}) }, reason: `story undo of ${stageLabel(move.from || log.at(-2).stage)} → ${stageLabel(move.stage)}`, why: "undo" } } };
}

/** A Done story over stories.doneDays old (its doneAt, else its resolution's time): out of the lists, kept in the store (Spec values 5) */
function oldDone(item, config, now = Date.now()) {
  const at = Date.parse(item.doneAt || item.resolution?.at || "");
  return item.stage === "done" && Number.isFinite(at) && now - at > (config?.stories?.doneDays ?? 14) * 86400000;
}

module.exports = { moveTo, refuse, refusedLines, undoFact, oldDone };
