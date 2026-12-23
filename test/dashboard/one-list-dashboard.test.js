// docs/specs/story-list-line.md, value 8, journey same-dashboard (#1191). Both tests are GUARDS that pass before the change
// on purpose. test/fixtures/one-list-dashboard.json holds what /api/state and /api/plan answered BEFORE "One list with a
// line" for the made-up project below; never save it again from changed code. Test 2 guards this story's own branch.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { ROOT, PIN } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const { serve, ask, lib } = require("../helpers/dashboard-live");
const { at, story, track, batch, writeOld } = require("../helpers/old-list");

// #1191 value 3: in the fixture done, all, next and the steps list were changed by hand: every story above the line is a step and counts
const FIXTURE = path.join(ROOT, "test", "fixtures", "one-list-dashboard.json");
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

/** An answer with what changes from run to run taken out: the start's ids, this run's own times, and the order numbers
 * (the update deals them anew; what they order is compared through plan.todo and the steps) */
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([key]) => !["boot", "seq", "order"].includes(key)).map(([key, one]) => [key, stable(one)]));
  // #1191 value 6: an old track command in the fixture reads as its successor; the field's meaning stays
  if (typeof value === "string") value = value.replace(/story track move (\d+) <track>/g, "story set $1 --track <track>");
  return typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value) && !value.startsWith("2026-01-") ? "<time>" : value;
}

async function answers(t, root) {
  const dashboard = await serve(t, root, { now: () => NOW });
  const out = {};
  for (const route of ["/api/state", "/api/plan"]) {
    const got = await ask(dashboard, route);
    assert.equal(got.status, 200, `${route}: ${got.body}`);
    out[route] = stable(JSON.parse(got.body));
  }
  return out;
}

/** What `trickster update` does to the state: every state step past the state's format (none before this story) */
function updateState(dir) {
  const { MIGRATIONS } = lib("lib", "migrations.js");
  const { FORMAT } = lib("lib", "config.js");
  const from = JSON.parse(fs.readFileSync(path.join(dir, "format.json"), "utf8")).format;
  for (const step of MIGRATIONS.filter((one) => one.to > from && one.to <= 22 && one.state)) step.state(dir); // step 23 (#1192) lets parts stand alone: not what this guards
  fs.writeFileSync(path.join(dir, "format.json"), JSON.stringify({ format: FORMAT, version: PIN }));
}

test("GUARD (passes before the change): /api/state and /api/plan answer as before the one list, also after an idea, a move and a merge", { timeout: 180000 }, async (t) => {
  const p = storyProject(t);
  const gh = path.join(p.dir, "prs.json");
  fs.writeFileSync(gh, "[]");
  const was = { TRICKSTER_GH: process.env.TRICKSTER_GH, FAKE_GH_FILE: process.env.FAKE_GH_FILE };
  Object.assign(process.env, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: gh });
  t.after(() => { for (const [key, value] of Object.entries(was)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  // the format the code before this story reads, so the update step of this story runs on it
  const dir = writeOld(p.main, { items: items(), batch: batch([1, 4, 5]), plan, facts, format: 21, version: PIN });
  const saved = process.env.SAVE_1191 ? {} : JSON.parse(fs.readFileSync(FIXTURE, "utf8"));

  updateState(dir);
  if (process.env.SAVE_1191) saved.before = await answers(t, p.main);
  assert.deepEqual(await answers(t, p.main), stable(saved.before));

  p.ok("idea", "A darker theme", "--from", "9", "--why", "Easier at night.", "--track", "shop");// the add: `story add` is refused while a batch or a line is set
  p.ok("move", "10", "--before", "9");
  const merged = lib("story", "store.js").openStore(p.main).record({ story: "4", kind: "merged", by: "watcher", via: "tool", data: { pr: 4 } });
  assert.equal(merged.error, undefined, merged.error);
  if (process.env.SAVE_1191) { saved.after = await answers(t, p.main); fs.writeFileSync(FIXTURE, `${JSON.stringify(saved, null, 1)}\n`); }
  assert.deepEqual(await answers(t, p.main), stable(saved.after));
});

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

test("GUARD: on this story's branch no screen file (ui.files) differs from main", { timeout: 120000 }, (t) => {
  const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 }).trim();
  const branch = process.env.GITHUB_HEAD_REF || git("rev-parse", "--abbrev-ref", "HEAD");
  if (!/(^|\/)a-1191-/.test(branch)) return t.skip(`not story #1191's branch: ${branch}`);
  const changed = git("diff", "--name-only", git("merge-base", "origin/main", "HEAD")).split("\n").filter(Boolean); // throws: an unreadable diff fails
  const config = lib("lib", "config.js").loadConfig(ROOT);
  assert.ok(config.ui.files.length, "this repository names its screen files");
  const { isScreenChange } = lib("lib", "ui-targets.js");
  assert.deepEqual(changed.filter((file) => isScreenChange([file], config)), []);
});
