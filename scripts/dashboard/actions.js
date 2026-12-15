// Answer, triage and Stop routes. Every write acts as the owner and validates the expected version.
const fs = require("node:fs");
const path = require("node:path");
const { triage } = require("../story/inbox");
const { addStory } = require("../story/stories");
const { findMain } = require("../story/mains");
const { RUN_ID } = require("./data");
const { readJson, writeJson } = require("../lib/artifacts");
const { ownerAlive, writtenAt, pendingLane } = require("../lib/check-runs");
const refused = (status, error, code) => ({ status, error, ...(code ? { code } : {}) });
const changed = (item, expect) => item.updatedAt !== expect ? refused(409, `#${item.id} changed since`, "changed") : null;
const needExpect = (body) => typeof body.expect === "string" ? null : refused(400, "expect is required");
function answer(store, id, body, now, opts = {}) {
  if (typeof body.text !== "string" || !body.text.trim() || body.text.trim().length > 2000) return refused(400, "An answer is 1 to 2000 characters");
  if (needExpect(body)) return needExpect(body);
  const cap = require("../story/round-cap");
  const done = store.change((list) => {
    const item = list.items.find((one) => one.id === id);
    if (!item) return refused(404, `No story #${id}`);
    const stale = changed(item, body.expect);
    if (stale) return stale;
    if (!item.needs) return refused(409, `#${id} has no question for you`);
    const at = new Date(Math.max(now, (Date.parse(item.updatedAt) || 0) + 1)).toISOString();
    // a round-cap question: the same ruling as `trickster story answer` (one of the four answers, its effects), as the owner at the page
    const asked = cap.openOf(item);
    if (asked && opts.ownerBar === false) return refused(403, "The round-cap ruling is the owner's: from the dashboard page only");
    if (asked) return cap.answer(list, id, asked.id, body.text, { now: Date.parse(at), source: `owner (dashboard ${at})`, config: store.config, kinds: store.kinds });
    const next = { ...item, needs: null, updatedAt: at, touchedAt: at,
      log: [...(item.log || []), { at, by: "you", type: "decision", kind: "decision", source: `dashboard answer ${at}`, text: `${item.needs.slice(0, 200)} · You: ${body.text.trim()}` }] };
    return { status: 200, id, updatedAt: at, item: next, list: { ...list, items: list.items.map((one) => one.id === id ? next : one) } };
  });
  if (done.drop && !done.error) { const closed = cap.finish(store, id, done.drop, { now }); if (closed.error) return closed; }
  return done;
}
function triageFields(body) {
  const fields = Object.fromEntries(Object.entries(body).filter(([key]) => !["expect", "exit"].includes(key)));
  const choices = { accept: [["main"], ["story"]], duplicate: [["to"]], decline: [["reason"]], snooze: [["until"], ["on"]] };
  if (!Object.hasOwn(choices, body.exit)) return { error: refused(400, "An Inbox exit is accept, duplicate, decline or snooze") };
  const valid = choices[body.exit].some((keys) => keys.length === Object.keys(fields).length && keys.every((key) => Object.hasOwn(fields, key)
    && (["main", "story", "to", "on"].includes(key) ? Number.isSafeInteger(fields[key]) && fields[key] > 0 : typeof fields[key] === "string")));
  return valid ? { fields } : { error: refused(400, `Triage: ${body.exit} needs ${choices[body.exit].map((keys) => keys.join(", ")).join(" or ")}`) };
}
function inboxTriage(store, id, body, now) {
  const checked = triageFields(body);
  if (checked.error) return checked.error;
  if (needExpect(body)) return needExpect(body);
  return store.change((list) => {
    const item = list.items.find((one) => one.id === id);
    if (!item) return refused(404, `No story #${id}`);
    const stale = changed(item, body.expect);
    if (stale) return stale;
    const result = triage(list, id, body.exit, checked.fields, { by: "you", agent: false, away: false, config: store.config, now });
    return result.error ? result : { ...result, id, exit: body.exit, to: checked.fields.main ?? checked.fields.story ?? checked.fields.to };
  });
}
function stop(store, id, now) {
  if (!RUN_ID.test(id)) return refused(404, "No such run");
  const file = path.join(store.dir, "checks", `${id}.json`), request = path.join(store.dir, "checks", `${id}.stop`);
  const run = readJson(file, null, { warn: () => {} });
  if (!run || !Array.isArray(run.lanes)) return refused(404, "No such run");
  if (!run.lanes.some(pendingLane)) return refused(409, "Finished: nothing to stop");
  const stopped = { at: new Date(now).toISOString(), by: "you" };
  const written = writtenAt(file);
  try { fs.writeFileSync(request, JSON.stringify(stopped), { flag: "wx" }); }
  catch (error) { if (error.code === "EEXIST") return refused(409, "Already stopping"); throw error; }
  if (!ownerAlive({ ...run, written })) {
    // Re-read before replacing, so a just-finished record keeps its actual result.
    const latest = readJson(file, run);
    if (latest.lanes.some(pendingLane)) writeJson(file, { ...latest, stopped, lanes: latest.lanes.map((lane) => pendingLane(lane) ? { ...lane, status: "stopped" } : lane) });
    fs.rmSync(request, { force: true });
    return { status: 200, gone: true };
  }
  return { status: 202 };
}
/** A sub-story added under an active main story, through `story add`'s own rules (planned stories are uncapped) */
function addSub(store, id, body, now) {
  return store.change((list) => {
    const found = findMain(list, id);
    if (found.error) return found;
    const result = addStory(list, { title: typeof body.title === "string" ? body.title : "", parent: found.item.id }, { by: "you", config: store.config, now });
    return result.error ? result : { ...result, id: result.item.id, stage: result.item.stage };
  });
}
/** Look OK (the look-ok fact by you, the merge gate's) or Needs changes (a note in the story's log), from the peek of a Your look card */
function look(store, id, body, now) {
  const item = store.read().items.find((one) => one.id === id);
  if (!item) return refused(404, `No story #${id}`);
  if (item.stage !== "look") return refused(409, `#${id} is not waiting for your look`);
  if (body.verdict === "ok") return store.record({ story: String(id), kind: "look-ok", by: "you", data: {} });
  if (body.verdict !== "changes" || typeof body.text !== "string" || !body.text.trim() || body.text.length > 500) return refused(400, "A look is { verdict: \"ok\" } or { verdict: \"changes\", text } (1 to 500 characters)");
  return store.change((list) => {
    const at = new Date(now).toISOString();
    const next = { ...item, ...list.items.find((one) => one.id === id), updatedAt: at, touchedAt: at };
    next.log = [...(next.log || []), { at, by: "you", type: "decision", kind: "decision", source: `dashboard look ${at}`, text: `Needs changes: ${body.text.trim()}` }];
    return { status: 200, id, item: next, list: { ...list, items: list.items.map((one) => (one.id === id ? next : one)) } };
  });
}
function action(store, parts, body, now, opts = {}) {
  if (parts.length !== 4 || parts[0] !== "api") return null;
  const [, kind, rawId, verb] = parts;
  let result;
  if (kind === "checks" && verb === "stop") result = stop(store, rawId, now);
  else if (/^[1-9]\d*$/.test(rawId) && kind === "stories" && verb === "answer") result = answer(store, Number(rawId), body, now, opts);
  else if (/^[1-9]\d*$/.test(rawId) && kind === "stories" && verb === "subs") result = addSub(store, rawId, body, now);
  else if (/^[1-9]\d*$/.test(rawId) && kind === "inbox" && verb === "triage") result = inboxTriage(store, Number(rawId), body, now);
  else if (/^[1-9]\d*$/.test(rawId) && kind === "story" && verb === "look") result = look(store, Number(rawId), body, now);
  else if (/^[1-9]\d*$/.test(rawId) && kind === "story" && verb === "first-use") result = store.record({ story: rawId, kind: "first-use", by: "you", data: { value: "done" } }); // Mark used
  else return null;
  if (result.error) return { status: result.status, body: { error: result.error, ...(result.code ? { code: result.code } : {}) } };
  const keys = verb === "subs" ? ["status", "id", "stage", "warning"] : kind === "stories" ? ["status", "id", "updatedAt"] : kind === "inbox" ? ["status", "id", "exit", "to"] : ["status", "gone"];
  return { status: result.status, body: Object.fromEntries(keys.filter((key) => result[key] !== undefined).map((key) => [key, result[key]])) };
}
module.exports = { action, answer, inboxTriage, triageFields, stop, look };
