// docs/specs/story-list-line.md, value 8, journey same-dashboard (#1191): what stays true of the dashboard over the one
// list. The saved answers of the old model (parts under a main story) went with #1192.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PIN } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const { serve, ask, lib } = require("../helpers/dashboard-live");
const { at, story, track, batch, writeOld } = require("../helpers/old-list");

const NOW = Date.parse(at(10, 12));

const items = () => [
  story(1, "Cart page", { level: "main", feature: true }),
  story(2, "Cart totals", { parent: 1 }),
  story(3, "Cart coupons", { parent: 1, done: 4, link: { pr: 3, branch: "docs/a-3-coupons" } }),
  story(4, "Search box", { link: { pr: 4, branch: "docs/a-4-search" } }),
  story(5, "Print receipt"),
  story(6, "Shop front", { level: "main" }),
  story(7, "Shop banner", { parent: 6 }), // in no track list
  story(8, "Gift cards"),
  story(9, "Loose colours"),
  story(10, "Loose fonts"),
  story(11, "Maybe a wishlist", { idea: true }),
];
const plan = { version: 1, tracks: [track("shop", "Shop", [6, 8])], needs: [{ n: 1, text: "Pick a colour", story: 9, by: "claude", at: at(2) }] };
const facts = [{ ts: at(4), story: "3", kind: "merged", by: "watcher", via: "tool", data: { pr: 3 } }];

/** What `trickster update` does to the state: every state step past the state's format */
function updateState(dir) {
  const { MIGRATIONS } = lib("lib", "migrations.js");
  const { FORMAT } = lib("lib", "config.js");
  const from = JSON.parse(fs.readFileSync(path.join(dir, "format.json"), "utf8")).format;
  for (const step of MIGRATIONS.filter((one) => one.to > from && one.to <= 22 && one.state)) step.state(dir); // step 23 (#1192) lets parts stand alone: not what this guards
  fs.writeFileSync(path.join(dir, "format.json"), JSON.stringify({ format: FORMAT, version: PIN }));
}

test("Next in the plan follows the one order: a story moved first comes first, with or without a track", { timeout: 180000 }, async (t) => {
  const p = storyProject(t);
  writeOld(p.main, { items: items(), batch: batch([1, 4, 5]), plan, facts, format: 21, version: PIN });
  updateState(path.join(p.main, ".trickster"));
  const dashboard = await serve(t, p.main, { now: () => NOW });
  const first = async () => {
    const got = await ask(dashboard, "/api/state");
    assert.equal(got.status, 200, got.body);
    let todo;
    JSON.parse(got.body, (key, value) => { if (key === "todo" && Array.isArray(value) && value[0]?.group) todo = value; return value; });
    return todo?.[0];
  };
  for (const id of [10, 8]) { // #10 stands in no track, #8 in the track
    p.ok("move", String(id), "first");
    assert.deepEqual(await first(), { id, group: "next" });
  }
});

test("one count: with a line /api/state and /api/plan say what `story line` says", { timeout: 180000 }, async (t) => {
  const p = storyProject(t);
  p.ok("track", "add", "Shop", "--direction", "go");
  for (let n = 1; n <= 6; n += 1) p.ok("add", `Story ${n}`, "--kind", "docs", "--track", "shop");
  p.ok("line", "after", "2");
  assert.match(p.ok("line"), /\b0 of 2 done\b/);
  const dashboard = await serve(t, p.main);
  const json = async (route) => JSON.parse((await ask(dashboard, route)).body);
  const row = (await json("/api/state")).plan, panel = await json("/api/plan"); // `done` of /api/plan is the Done tile's list
  assert.deepEqual([row.done, row.all, panel.all, panel.done.length], [0, 2, 2, 0]);
});
