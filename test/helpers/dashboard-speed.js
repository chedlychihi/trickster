// Helpers of the dashboard speed tests (docs/specs/dashboard-speed.md, #659): call counters on the seams the speed work
// must keep (see the hand-off), a small project with an Inbox and a Done list, and a big one (500 stories, 7000 facts)
// generated in the test. Load this file BEFORE anything requires scripts/dashboard/server.js: it wraps the draw entries
// that parts.js and the page code take at require time.
const fs = require("node:fs");
const board = require("../../scripts/dashboard/board");
const data = require("../../scripts/dashboard/data");
const { project, minimalConfig } = require("./project");
const { fixture, lib, serve, until, stream } = require("./dashboard-live");
const { legacyMove } = require("./stage-moves");

// Seams: story drawing is counted at board.js's two draw entries, state reads at data.readState (its facts counted when
// walked); server.js takes both at require time, so the wrapped ones are the ones it calls
const calls = { boardPage: 0, boardParts: 0, readState: 0, factsWalked: 0 };
/** The facts array behind a proxy that counts what code does with it: each method or iterator taken (not length or an index) */
const walked = (facts, counter = calls, key = "factsWalked") => new Proxy(facts, { get(target, prop, receiver) { if (prop !== "length" && !/^\d+$/.test(String(prop))) counter[key] += 1; return Reflect.get(target, prop, receiver); } });
for (const [mod, name] of [[board, "boardPage"], [board, "boardParts"], [data, "readState"]]) {
  const real = mod[name];
  mod[name] = (...args) => { calls[name] += 1; const out = real(...args); return name === "readState" ? { ...out, facts: walked(out.facts) } : out; };
}
const drawn = () => calls.boardPage + calls.boardParts;
const reset = () => Object.assign(calls, { boardPage: 0, boardParts: 0, readState: 0, factsWalked: 0 });

/** A dashboard on port 0 (see dashboard-live serve); the counters above count what it does */
const serveCounting = (t, root, options = {}) => serve(t, root, options);

/** Counts reads of the story and fact files (fs.readFileSync) while a test runs; restored after it */
function watchReads(t) {
  const real = fs.readFileSync;
  const seen = { n: 0 };
  fs.readFileSync = function patched(file, ...rest) {
    if (/(^|[\\/])(stories\.json|facts\.jsonl)$/.test(String(file))) seen.n += 1;
    return real.call(this, file, ...rest);
  };
  t.after(() => { fs.readFileSync = real; });
  return seen;
}

/** The fixture of dashboard-live plus 7 Inbox ideas (the first with a hostile title) and 3 Done stories */
function small(t) {
  const where = fixture(t);
  const { addStory } = lib("story", "stories.js");
  const add = (fields) => where.store.change((list) => addStory(list, { doneWhen: ["x"], ...fields }, { by: "you" })).item;
  for (let n = 1; n <= 7; n++) add({ title: n === 1 ? "<img src=x onerror=alert(7)> idea" : `Idea number ${n}`, stage: "inbox" });
  const done = [1, 2, 3].map((n) => add({ title: n === 1 ? "<b onmouseover=alert(8)>shipped</b>" : `Shipped thing ${n}`, kind: "fix" }));
  for (const item of done) legacyMove(where.store, item.id, "done");
  const items = where.store.read().items;
  return { ...where, inbox: items.filter((one) => one.stage === "inbox"), done: items.filter((one) => one.stage === "done") };
}

/** 500 stories (30% Inbox, 30% Done, the rest To do or building) and 7000 facts on the building ones */
function big(t, { stories = 500, facts = 7000 } = {}) {
  const where = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" } }) });
  const { openStore } = lib("story", "store.js");
  const { addStory, setStory } = lib("story", "stories.js");
  const store = openStore(where.main);
  const at = Date.now();
  const branches = {};
  store.change((list) => {
    let next = list;
    for (let n = 1; n <= stories; n++) {
      const slot = n % 10;
      const added = addStory(next, { title: `Story ${n} with a title of some length`, doneWhen: ["x"], kind: n % 2 ? "feature" : "fix", stage: slot < 3 ? "inbox" : "todo" }, { by: "you", now: at });
      if (added.error) throw new Error(`fixture: ${added.error}`);
      next = added.list;
      const fields = slot >= 3 && slot < 6 ? { stage: "done" } : slot >= 6 && slot < 9 ? { branch: `feature/a-${added.item.id}-x` } : null;
      if (!fields) continue;
      const set = setStory(next, String(added.item.id), fields, { by: "you", now: at + 1 });
      if (set.error) throw new Error(`fixture: ${set.error}`);
      next = set.list;
      if (fields.branch) branches[fields.branch] = { head: "a".repeat(40), ahead: 1 };
    }
    return { status: 200, list: next };
  });
  lib("story", "view.js").writeView(store.dir, { at: new Date(at).toISOString(), prs: {}, branches });
  const items = store.read().items;
  const building = items.filter((one) => one.link?.branch);
  const lines = [];
  const roles = ["test-writer", "builder"];
  const kinds = ["agent-started", "tests-written", "agent-started", "built", "approved", "queued", "agent-stopped"];
  for (let n = 0; n < facts; n++) {
    const item = building[n % building.length];
    const kind = kinds[Math.floor(n / building.length) % kinds.length];
    const data = kind === "agent-started" ? { role: roles[Math.floor(n / building.length / 2) % 2] } : kind === "tests-written" ? { branch: "b", commit: "c", failing: 1 } : {};
    lines.push(JSON.stringify({ ts: new Date(at - (facts - n) * 60000).toISOString(), story: `${store.clone()}-${item.id}`, kind, by: "claude", data }));
  }
  fs.writeFileSync(store.factsFile, `${lines.join("\n")}\n`);
  return { ...where, store, items, inbox: items.filter((one) => one.stage === "inbox"), done: items.filter((one) => one.stage === "done"), building };
}

module.exports = { calls, walked, drawn, reset, serveCounting, watchReads, small, big, until, stream };
