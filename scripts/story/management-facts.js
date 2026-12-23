// Replay the management facts, including effects on other stories. No writes or validation here.
const M = require("./management");
const Waits = require("./waits");
const { iso } = require("./text");
const ownKinds = ["resolved", "triaged", "main-added", "main-renamed", "main-merged", "main-retired"];

function applyOwn(item, fact, now) {
  const { moveTo } = require("./stories");
  const data = fact.data || {};
  const by = fact.by || "trickster";
  const at = Date.parse(fact.ts) || now;
  let next = { ...item };
  if (fact.kind === "main-added") next = { ...next, level: "main", title: data.title || next.title };
  if (fact.kind === "main-renamed") next.title = data.title;
  if (["main-merged", "main-retired"].includes(fact.kind)) {
    next = moveTo(next, "done", { by, now: at, why: fact.kind });
    next.resolution = M.resolution(fact.kind === "main-merged" ? "moved" : "wont-do", data.into ? { to: data.into } : { reason: "main story retired" }, by, at);
  }
  if (fact.kind === "resolved") {
    const resolution = M.resolution(data.kind, data, by, at);
    if (data.step !== undefined) {
      if (!next.steps.some((step) => step.id === Number(data.step)) && data.stepText) {
        const restored = require("./steps").makeStep(Number(data.step), data.stepDetails || data.stepText, { now: at, type: data.stepType || "task", serves: data.serves });
        next.steps = [...next.steps, { ...restored, ...(data.stepFrom !== undefined ? { from: data.stepFrom } : {}), addedAt: data.stepAddedAt || restored.addedAt }];
        next.nextStep = Math.max(next.nextStep || 1, Number(data.step) + 1);
      }
      next.steps = next.steps.map((step) => {
        if (step.id !== Number(data.step)) return step;
        const { doneAt, doneBy, ...rest } = step;
        const parked = data.kind === "parked" && data.to !== undefined ? { story: Number(data.to) } : {};
        return { ...rest, ...parked, done: data.kind !== "parked", ...(data.kind !== "parked" ? { doneBy: by, doneAt: iso(at) } : {}), resolution };
      });
    } else {
      next = moveTo(next, data.kind === "parked" ? "hold" : "done", { by, now: at, why: "resolved" });
      next.resolution = resolution;
    }
  }
  if (fact.kind === "triaged") {
    delete next.expiresAt;
    if (data.exit !== "snooze") delete next.inbox;
    delete next.snoozeUntil;
    delete next.snoozeOn;
    delete next.snoozeSeen;
    next.exit = data.exit;
    if (data.exit === "snooze") {
      if (data.until) next.snoozeUntil = data.until;
      if (data.on) next.snoozeOn = Number(data.on);
    } else if (data.exit === "accept" && data.main) {
      next = moveTo(next, "todo", { by, now: at, why: "accepted" });
      next.parent = Number(data.main);
      if (data.moves) next.moves = Number(data.moves);
      delete next.resolution;
    } else if (data.exit === "accept" && !data.story) {
      next = moveTo(next, "todo", { by, now: at, why: "accepted" });
      delete next.resolution;
    } else {
      next = moveTo(next, "done", { by, now: at, why: data.exit });
      next.resolution = M.resolution(data.exit === "decline" ? "wont-do" : data.exit === "duplicate" ? "duplicate" : "moved", { ...data, ...(data.story ? { to: data.story } : {}) }, by, at);
    }
  }
  return next;
}

function related(list, source, fact, counts, now) {
  const data = fact.data || {};
  const at = Date.parse(fact.ts) || now;
  if (fact.kind === "triaged" && data.exit === "snooze" && data.on) {
    return { ...list, items: list.items.map((item) => item.id === source.id ? { ...item, snoozeSeen: counts.get(Number(data.on)) || 0 } : item) };
  }
  const transfer = fact.kind === "triaged" && data.exit === "accept" && data.story || fact.kind === "resolved" && data.step && data.kind === "moved" && data.to;
  const duplicate = fact.kind === "triaged" && data.exit === "duplicate" && data.to || fact.kind === "resolved" && ["duplicate", "moved", "put into"].includes(data.kind) && !transfer && data.to;
  const step = data.step ? source.steps.find((one) => one.id === Number(data.step)) || { text: data.stepText, details: data.stepDetails, from: data.stepFrom } : null;
  const text = String(step?.details || step?.text || source.details || source.title);
  const stepText = text.split("\n\nWhy: ")[0]; // an idea's why stays on the idea, not on its step (#1118); a duplicate's log keeps all of it
  return { ...list, items: list.items.map((item) => {
    if (fact.kind === "main-merged" && item.parent === source.id) return M.touch({ ...item, parent: Number(data.into) }, at);
    if (transfer && item.id === Number(transfer)) {
      if (item.stage === "inbox") return item;
      const from = data.folded ? source.id : step?.from;
      if (from !== undefined && item.steps.some((step) => step.from === from)) return item;
      const added = require("./steps").changeStep(item, { add: stepText, type: data.stepType || "task", serves: data.serves || 1, ...(from !== undefined ? { from } : {}) }, { by: fact.by, now: at, lines: item.doneWhen?.length ? item.doneWhen : list.items.find((one) => one.id === item.parent)?.doneWhen || [] });
      return added.item ? M.touch(added.item, at) : item;
    }
    if (duplicate && item.id === Number(duplicate)) {
      // Long ideas become several bounded log entries, retaining their whole text.
      let next = data.folded ? require("./steps").foldStep(item, source, { by: fact.by, now: at, ...(data.folded === "step" ? { text: stepText } : {}) }).item || item : item;
      for (let offset = 0; offset < text.length; offset += 2000) {
        const entry = M.logEntry(next, "moved-in", text.slice(offset, offset + 2000), { by: fact.by, now: at, fields: { from: source.id } });
        if (entry.item) next = entry.item;
      }
      return next;
    }
    return item;
  }) };
}

function wake(list, counts, now, touched, view = list.view || {}) {
  let changed = false;
  list = Waits.release(list, now, view, touched); // a hold whose ends are reached is free again (#931)
  const items = list.items.map((item) => {
    const due = item.snoozeUntil && item.snoozeUntil <= iso(now).slice(0, 10);
    const on = item.snoozeOn && (counts.get(item.snoozeOn) || 0) > (item.snoozeSeen || 0);
    const parked = item.stage === "hold" && item.resolution?.kind === "parked" && item.resolution.until <= iso(now).slice(0, 10);
    if (!due && !on && !parked) return item;
    changed = true;
    const { snoozeUntil, snoozeOn, snoozeSeen, exit, ...next } = item;
    touched.push(item.id);
    if (parked) {
      delete next.resolution;
      return M.touch(require("./stories").moveTo(next, "inbox", { now, by: "trickster", why: "parked date reached" }), now);
    }
    return next;
  });
  return changed ? { ...list, items } : list;
}

module.exports = { ownKinds, applyOwn, related, wake };
