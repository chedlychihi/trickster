// Answer and Stop routes. Every write acts as the owner and validates the expected version.
const fs = require("node:fs");
const path = require("node:path");
const { setStory } = require("../story/stories");
const waits = require("../story/waits");
const { RUN_ID } = require("./data");
const { readJson, writeJson } = require("../lib/artifacts");
const { ownerAlive, writtenAt, pendingLane } = require("../lib/check-runs");
const refused = (status, error, code) => ({ status, error, ...(code ? { code } : {}) });
const changed = (item, expect) => item.updatedAt !== expect ? refused(409, `#${item.id} changed since`, "changed") : null;
const needExpect = (body) => typeof body.expect === "string" ? null : refused(400, "expect is required");
/** #1273 value 12: the line for the session that asked, else the story's last agent's; a failed write is logged, the answer stands */
function tell(store, { id, step, text }, log = () => {}) {
  try {
    const refs = [String(id), require("../story/clone").refOf(id, store.clone())];
    const session = step.session || require("../story/facts").readFacts(store.factsFile).facts
      .findLast((one) => one.kind === "agent-started" && one.data?.session && refs.includes(String(one.story)))?.data.session;
    require("../hooks/agents-status-lib").push(store.dir, session, `You answered #${id} step ${step.id} on the dashboard: "${text}"`);
  } catch (error) { log(`the answer to #${id} step ${step.id} was not queued for its session: ${error.message}`); }
}
function answer(store, id, body, now, opts = {}) {
  if (opts.ownerBar === false) return refused(403, "An answer is the owner's: from the dashboard page only"); // #1273 value 11
  if (typeof body.text !== "string" || !body.text.trim() || body.text.trim().length > 2000) return refused(400, "An answer is 1 to 2000 characters");
  if (needExpect(body)) return needExpect(body);
  const cap = require("../story/round-cap"), S = require("../story/stories");
  const text = require("../story/text").clean(body.text);
  let said = null;
  const done = store.change((list) => {
    const item = list.items.find((one) => one.id === id);
    if (!item) return refused(404, `No story #${id}`);
    const stale = changed(item, body.expect);
    if (stale) return stale;
    if (!item.needs) return refused(409, `#${id} has no question for you`);
    const at = new Date(Math.max(now, (Date.parse(item.updatedAt) || 0) + 1)).toISOString();
    // a round-cap question: the same ruling as `trickster story answer` (one of the four answers, its effects), as the owner at the page
    const { shownQuestion, isRoundCap } = require("../story/steps");
    const step = shownQuestion(item), asked = step && isRoundCap(step) ? step : null; // the cap only when it is the question shown
    if (step) said = { id, step, text };
    if (asked) return cap.answer(list, id, asked.id, body.text, { now: Date.parse(at), source: `owner (dashboard ${at})`, config: store.config, kinds: store.kinds });
    let closed = { ...item, needs: null }; // a text without a step is cleared
    if (step) {
      const done = S.stepStory(list, id, { step: step.id, answer: body.text }, { by: "you", now: Date.parse(at) }); // as `story answer` does
      if (done.error) return done;
      closed = done.item;
    }
    const next = { ...closed, updatedAt: at, touchedAt: at,
      log: [...(closed.log || []), { at, by: "you", type: "decision", kind: "decision", source: `dashboard answer ${at}`, text: `${require("../story/steps").shownNeeds(item).needs.slice(0, 200)} · You: ${body.text.trim()}` }] };
    return { status: 200, id, updatedAt: at, item: next, list: { ...list, items: list.items.map((one) => one.id === id ? next : one) } };
  });
  if (said && !done.error) tell(store, said, opts.log);
  if (done.drop && !done.error) { const closed = cap.finish(store, id, done.drop, { now }); if (closed.error) return closed; }
  return done;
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
/** "On hold" on the page is `story hold --ask` (#1192 value 4), as the owner */
function askHold(store, id, expect, now) {
  return store.change((list) => {
    const checked = waits.check(list, id, { why: "on hold", ask: true }, { now, waitDays: waits.waitDaysOf(store) });
    const result = setStory(list, id, { stage: "hold" }, { by: "you", now, expect, why: "on hold", kinds: store.kinds, config: store.config });
    if (!result.item) return result;
    const item = { ...result.item, hold: checked.hold };
    return { ...result, item, list: { ...result.list, items: result.list.items.map((one) => (one.id === item.id ? item : one)) }, facts: [{ story: String(item.id), kind: "hold", by: "you", data: { ...checked.hold, after: [] } }] };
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
  else if (/^[1-9]\d*$/.test(rawId) && kind === "story" && verb === "look") result = look(store, Number(rawId), body, now);
  else if (/^[1-9]\d*$/.test(rawId) && kind === "story" && verb === "first-use") result = store.record({ story: rawId, kind: "first-use", by: "you", data: { value: "done" } }); // Mark used
  else return null;
  if (result.error) return { status: result.status, body: { error: result.error, ...(result.code ? { code: result.code } : {}) } };
  const keys = kind === "stories" ? ["status", "id", "updatedAt"] : ["status", "gone"];
  return { status: result.status, body: Object.fromEntries(keys.filter((key) => result[key] !== undefined).map((key) => [key, result[key]])) };
}
module.exports = { action, answer, stop, look, askHold };
