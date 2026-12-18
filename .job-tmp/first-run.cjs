const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { train, say } = require("../test/helpers/merge-train");
const { openStore } = require("../scripts/story/store");
const { inFlight } = require("../scripts/story/mains");
const T = require("../scripts/story/tracks");
const cleanups = [];
try {
  const p = train({ after: (fn) => cleanups.push(fn) }, [{}]);
  const store = openStore(p.main);
  store.change((list) => ({ status: 200, list: { ...list, next: 3, items: [
    { ...list.items[0], parent: 2, agent: "builder" },
    { ...list.items[0], id: 2, title: "First-run parent", level: "main", link: null, agent: null, factsSeen: 0 },
  ] } }));
  assert.ok(!T.write(store, (plan, list) => T.VERBS.add({ words: ["Flow", 2], direction: "Ship", now: Date.now() }, plan, list)).error);
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, say(merged));
  assert.equal(store.read().items.find((item) => item.id === 1).stage, "done");
  assert.equal(inFlight(store.read()).length, 0);
  assert.equal(require("../scripts/story/cli-status").build(store).model.tracks[0].rows[0].parts, "parts 1/1 merged");
  console.log("Scratch merge (fake GitHub, real git): story done; part 1/1 merged; slots in flight 0");
  store.change((list) => ({ status: 200, list: { ...list, next: 5, batch: { name: "Run", ids: [2], at: new Date().toISOString() }, items: [
    ...list.items,
    { ...list.items[0], id: 3, parent: null, title: "Loose first-run story", resolution: undefined, doneAt: null, agent: null, link: null, factsSeen: 0, stageLog: [] },
    { ...list.items[0], id: 4, parent: null, title: "Outside first-run story", resolution: undefined, doneAt: null, agent: null, link: null, factsSeen: 0, stageLog: [{ stage: "building" }] },
  ] } }));
  const status = p.run("story", ["status", "--no-file"]);
  assert.equal(status.status, 0, say(status));
  const gaps = status.stdout.split("\n").filter((line) => /no track|outside the batch/.test(line));
  assert.equal(gaps.length, 2, status.stdout);
  assert.match(gaps[0], /track move 3/);
  assert.match(gaps[1], /batch add 4 --why/);
  console.log(gaps.join("\n"));
} finally {
  for (const fn of cleanups.reverse()) fn();
}
