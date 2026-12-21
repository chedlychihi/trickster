// #1005: the shared store covers script filings, crash recovery, fresh plans and concurrent writers.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { simplify, story, main, CLI } = require("../helpers/simplify");
const { openStore } = require("../../scripts/story/store");
const S = require("../../scripts/story/stories");
const Tracks = require("../../scripts/story/tracks");
const { MIGRATIONS } = require("../../scripts/lib/migrations");

const track = (id, stories = []) => ({ id, name: id, direction: id, stories, retiredAt: null });
function fixture(t) {
  const p = simplify(t, { tracks: { alpha: { words: ["hook"] }, beta: { words: ["screen"] } } });
  p.planFile = path.join(p.state, "plan.json");
  p.plan = () => JSON.parse(fs.readFileSync(p.planFile, "utf8"));
  p.writePlan = (tracks) => fs.writeFileSync(p.planFile, JSON.stringify({ version: 1, tracks, needs: [] }));
  p.writePlan([track("alpha"), track("beta")]);
  p.store = openStore(p.main);
  p.home = (id) => Tracks.readPlan(p.state).tracks.find((one) => !one.retiredAt && one.stories.includes(id))?.id;
  p.add = (title) => p.store.change((list) => S.addStory(list, { title }));
  return p;
}

test("script-created stories use the shared map and unmatched findings use General", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  const mapped = p.add("A hook finding");
  assert.equal(p.home(mapped.item.id), "alpha");
  const other = p.add("An unrelated finding");
  assert.equal(p.home(other.item.id), "general");
});

test("a failed story commit leaves the plan and list unchanged", { timeout: 120000 }, (t) => {
  const p = fixture(t), beforePlan = fs.readFileSync(p.planFile, "utf8"), beforeList = fs.readFileSync(p.listFile, "utf8");
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => {
    if (to === p.listFile) throw Object.assign(new Error("injected story write failure"), { code: "EIO" });
    return rename(from, to);
  };
  try { assert.throws(() => p.add("A hook crash"), /injected/); } finally { fs.renameSync = rename; }
  assert.equal(fs.readFileSync(p.planFile, "utf8"), beforePlan);
  assert.equal(fs.readFileSync(p.listFile, "utf8"), beforeList);
});

test("a crash before the plan projection leaves the story durably placed and the next filing recovers it", { timeout: 120000 }, (t) => {
  const p = fixture(t), rename = fs.renameSync;
  fs.renameSync = (from, to) => {
    if (to === p.planFile) throw Object.assign(new Error("injected projection failure"), { code: "EIO" });
    return rename(from, to);
  };
  let filed;
  try { filed = p.add("A hook recovery"); } finally { fs.renameSync = rename; }
  assert.ok(p.list().items.some((one) => one.id === filed.item.id));
  assert.equal(p.home(filed.item.id), "alpha", "the committed story includes its placement");
  const second = p.add("A screen recovery");
  assert.equal(p.home(second.item.id), "beta");
  assert.ok(p.plan().tracks.find((one) => one.id === "alpha").stories.includes(filed.item.id));
});

test("placement re-reads the plan after the filing callback and respects a later manual removal", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  const done = p.store.change((list) => {
    const result = S.addStory(list, { title: "A hook screen tie" });
    p.writePlan([track("beta"), track("alpha")]);
    return result;
  });
  assert.equal(p.home(done.item.id), "beta");
  p.writePlan([track("alpha")]);
  assert.equal(p.home(done.item.id), undefined, "a committed placement never resurrects a removed track");
});

test("two simultaneous CLI filings preserve both stories and placements", { timeout: 120000 }, async (t) => {
  const p = fixture(t);
  const children = [];
  t.after(() => { for (const child of children) if (child.exitCode === null) child.kill(); });
  const run = (title) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, "story", "idea", title, "--why", "Why and what"], { cwd: p.wt, windowsHide: true,
      env: { ...process.env, ...p.env }, stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let output = "";
    child.stdout.on("data", (text) => { output += text; });
    child.stderr.on("data", (text) => { output += text; });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve() : reject(new Error(output)));
  });
  await Promise.all([run("A hook one"), run("A hook two")]);
  const filed = p.list().items.filter((one) => /^A hook (one|two)$/.test(one.title));
  assert.equal(filed.length, 2);
  assert.notEqual(filed[0].id, filed[1].id);
  for (const item of filed) assert.equal(p.home(item.id), "alpha");
});

test("migration uses the map, places parents before parts and leaves overflow unfiled even after room opens", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.seed([story(2, { parent: 3 }), main(3, { title: "A hook parent" }), ...Array.from({ length: 61 }, (_, i) => story(i + 4))]);
  p.writePlan([track("alpha")]);
  const step = MIGRATIONS.find((one) => one.to === 18);
  assert.ok(step);
  step.state(p.state);
  assert.equal(p.home(2), "alpha");
  assert.equal(p.home(3), "alpha");
  const overflow = p.list().items.find((one) => !p.home(one.id));
  assert.ok(overflow);
  const plan = p.plan();
  plan.tracks.find((one) => one.id === "general").stories.shift();
  fs.writeFileSync(p.planFile, JSON.stringify(plan));
  const before = fs.readFileSync(p.listFile, "utf8") + fs.readFileSync(p.planFile, "utf8");
  assert.equal(step.state(p.state) || null, null);
  assert.equal(p.home(overflow.id), undefined);
  assert.equal(fs.readFileSync(p.listFile, "utf8") + fs.readFileSync(p.planFile, "utf8"), before);
});
