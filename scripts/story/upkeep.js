// docs/specs/story-pipeline.md part A (#1116): a story with parts is a main story (R1), and one whose parts are all done or
// dropped closes by itself (R3, the watcher tick). After the update it waits for one yes (R11): `story upkeep` lists,
// `story upkeep --yes` closes. Tests: test/journeys/story-pipeline.test.js, test/journeys/story-pipeline-update.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { writeJson } = require("../lib/artifacts");
const { event } = require("./management");
const { ownWork } = require("./mains");

/** `result` of a write, with every story that got a new part in it made a main story */
function promoteParents(before, result, { now }) {
  const old = new Map(before.items.map((item) => [item.id, item]));
  let { list } = result;
  const facts = [...(result.facts || [])];
  for (const child of result.list.items) {
    const was = old.get(child.id);
    if (!child.parent || child.inbox || (was && !was.inbox && was.parent === child.parent)) continue;
    const parent = list.items.find((item) => item.id === child.parent);
    if (!parent || parent.level === "main" || parent.inbox) continue;
    facts.push(...event(list, parent, "main-added", { title: parent.title }, { by: "claude", now }).facts);
    list = { ...list, items: list.items.map((item) => (item.id === parent.id ? { ...item, level: "main" } : item)) };
  }
  return list === result.list ? result : { ...result, list, facts };
}

/** The main stories to close now: a part or more, all done or dropped, own work done, no Done-when line or step open */
function closable(list) {
  const { openLines } = require("./links");
  const { openSteps } = require("./management");
  return list.items.filter((item) => {
    if (item.level !== "main" || item.stage === "done" || item.resolution || item.inbox || item.hold || ownWork(item)) return false;
    const parts = list.items.filter((one) => one.parent === item.id);
    if (!parts.length || !parts.every((one) => one.resolution?.kind !== "parked" && (one.stage === "done" || one.resolution))) return false;
    // a reopened story stays open until a part is finished after the reopen
    if (item.reopenedAt && !parts.some((one) => Date.parse(one.doneAt || one.resolution?.at) > Date.parse(item.reopenedAt))) return false;
    return !openLines(list, item).length && !openSteps(item);
  });
}

const flagOf = (store) => path.join(store.dir, "upkeep.json");

/** Closes what `closable` names → { closed: [items] } or { error } */
function close(store) {
  if (!closable(store.read()).length) return { closed: [] };
  let closed = [];
  const done = store.change((list) => {
    const S = require("./stories");
    const now = store.now();
    let next = list;
    const facts = [];
    closed = [];
    for (const item of closable(list)) {
      const result = S.doneStory(next, item.id, { by: "watcher", now });
      if (result.error) continue;
      next = result.list;
      facts.push(...event(next, result.item, "resolved", result.item.resolution, { by: "watcher", now }).facts);
      closed.push(item);
    }
    return { status: 200, list: next, facts };
  });
  return done.error ? { error: done.error } : { closed };
}

/** The watcher's pass → the lines to print; before the first yes it only says what waits */
function pass(store) {
  if (fs.existsSync(flagOf(store))) {
    const waiting = closable(store.read());
    if (waiting.length) return [`Upkeep would close ${waiting.map((item) => `#${item.id}`).join(", ")}: trickster story upkeep lists them, upkeep --yes closes`];
    fs.rmSync(flagOf(store), { force: true }); // nothing to ask about
  }
  const done = close(store);
  return done.error ? [`Upkeep: not closed: ${done.error}`] : done.closed.map((item) => `Upkeep: closed #${item.id} ${item.title}`);
}

/** The update's state step: the first run after it asks */
function askFirst(dir) {
  if (!fs.existsSync(path.join(dir, "stories.json"))) return null;
  writeJson(path.join(dir, "upkeep.json"), { waiting: true });
  return "stories: finished main stories close by themselves after one yes (trickster story upkeep lists them)";
}

// the format 20 step (lib/migrations.js): the main-story cap goes, and this clone's first close asks
const STEP = {
  to: 20,
  notice: (raw) => (Object.hasOwn(raw.stories?.caps || {}, "mains") ? "stories.caps.mains removed: a story with parts is a main story, with no limit" : null),
  config: (raw) => {
    if (!Object.hasOwn(raw.stories?.caps || {}, "mains")) return raw;
    const { mains, ...caps } = raw.stories.caps;
    const { caps: old, ...stories } = raw.stories;
    return { ...raw, stories: Object.keys(caps).length ? { ...stories, caps } : stories };
  },
  state: askFirst,
};

function run(rest, { store, env, out, err, caller }) {
  if (!rest.includes("--yes")) {
    const found = closable(store.read());
    for (const item of found) out(`Upkeep would close #${item.id} ${item.title}`);
    if (!found.length) out("Upkeep: nothing to close");
    return 0;
  }
  if (env.TRICKSTER_AGENT || caller?.()) { err("story upkeep --yes: only the main conversation closes stories"); return 1; }
  const done = close(store);
  if (done.error) { err(done.error); return 1; }
  fs.rmSync(flagOf(store), { force: true });
  for (const item of done.closed) out(`Upkeep: closed #${item.id} ${item.title}`);
  if (!done.closed.length) out("Upkeep: nothing to close");
  return 0;
}

module.exports = { promoteParents, closable, pass, run, STEP };
