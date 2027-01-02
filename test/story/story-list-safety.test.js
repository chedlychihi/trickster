// Switch must part B, story list safety (docs/specs/switch-part-b.md, story #376, Test plan): copies of the list and
// their restore, the move log with from and before, undo by a forced fact, the stale agent cleared by the watcher, old
// Done stories leaving `story list`, and the idle-slot line of `story orchestrate`. The store runs in-process on a fixed
// clock; the CLI on a throwaway project in a folder with spaces and non-ASCII letters (helpers/project.js).
// The contract these tests hold the spec by: the copies are `<state>/backups/list/*.json` (one file per copy, the
// manifest is not a .json file), the daily copies `<state>/backups/list/daily/*.json`; `story restore` prints each
// copy's file name and `story restore <name>` takes one; `story log --refused` prints one line per open refused move
// with its `#<id>`; `story list --all` shows every Done story.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");

const lib = (name) => require(path.join(ROOT, "scripts", "story", `${name}.js`)); // inside each test: one missing module fails its tests only
const MIN = 60000;
const DAY = 24 * 60 * MIN;
const NOON = new Date(2026, 10, 10, 12, 0, 0).getTime(); // local noon: a day's writes never cross the local day boundary

const stageMoves = () => require("../helpers/stage-moves");
const clockOf = (start) => ({ now: start });
const storeOf = (p, clock) => lib("store").openStore(p.main, { now: () => clock.now });
const ok = (result) => { assert.ok(result && !result.error, result?.error); return result; };
const add = (store, fields) => ok(store.change((list) => lib("stories").addStory(list, { doneWhen: ["it works"], ...fields }, { by: "you", now: store.now() }))).item.id;
const set = (store, id, fields) => ok(store.change((list) => lib("stories").setStory(list, String(id), fields, { by: "you", now: store.now() })));
const patch = (store, id, fields) => ok(store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === id ? { ...one, ...fields } : one)) }, item: list.items.find((one) => one.id === id) })));
const fact = (store, id, kind, data, by = "hook") => ok(store.record({ story: String(id), kind, by, data }));

const listDir = (p) => path.join(p.state, "backups", "list");
const jsonIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".json")).sort() : []);
const copies = (p) => jsonIn(listDir(p));
const dailies = (p) => jsonIn(path.join(listDir(p), "daily"));
const bytes = (file) => fs.readFileSync(file);
const sha = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");
/** The copy whose story #1 has this title */
const copyTitled = (p, title) => copies(p).find((name) => JSON.parse(fs.readFileSync(path.join(listDir(p), name), "utf8")).items.find((one) => one.id === 1)?.title === title);

// ---------- copies (Spec values 1)

test("copies: each changing write copies the list it replaces; 51 changes keep the newest 50; an unchanged reconcile takes none", { timeout: 180000 }, (t) => {
  const p = storyProject(t);
  const clock = clockOf(NOON);
  const store = storeOf(p, clock);
  add(store, { title: "Cart" });
  clock.now += 1000;
  assert.equal(store.reconcile().error, undefined); // the added fact applied now, so the last reconcile below has nothing new
  let before = null;
  for (let n = 1; n <= 51; n += 1) {
    clock.now += 1000;
    before = bytes(store.file);
    set(store, 1, { title: `Cart ${n}` });
  }
  const kept = copies(p);
  assert.equal(kept.length, 50, "the last 50 copies kept");
  assert.ok(kept.some((name) => sha(bytes(path.join(listDir(p), name))) === sha(before)), "the newest copy is the list the last write replaced, byte for byte");
  assert.ok(!copyTitled(p, "Cart") && copyTitled(p, "Cart 1"), "the oldest copy (the list before the first change) went first");
  clock.now += 1000;
  const done = store.reconcile();
  assert.equal(done.error, undefined);
  assert.deepEqual(copies(p), kept, "an unchanged reconcile takes no copy");
});

test("copies: one daily copy a day, the last 14 days kept", { timeout: 180000 }, (t) => {
  const p = storyProject(t);
  const clock = clockOf(NOON);
  const store = storeOf(p, clock);
  add(store, { title: "Cart" });
  for (let day = 0; day < 16; day += 1) {
    for (const hour of [0, 1]) {
      clock.now = NOON + day * DAY + hour * 3600000;
      set(store, 1, { title: `Cart ${day}.${hour}` });
    }
    if (day === 0) assert.equal(dailies(p).length, 1, "two writes on one day: one daily copy");
  }
  assert.equal(dailies(p).length, 14, "16 days of writes: the last 14 daily copies kept");
});

test("copies: two writers in the same second each take one whole copy", { timeout: 180000 }, (t) => {
  const p = storyProject(t);
  const clock = clockOf(NOON);
  const one = storeOf(p, clock);
  const two = storeOf(p, clock);
  add(one, { title: "Cart" });
  set(one, 1, { title: "First writer" });
  set(two, 1, { title: "Second writer" });
  const kept = copies(p);
  assert.equal(kept.length, 2, "one copy per write, none written over");
  for (const name of kept) assert.doesNotThrow(() => JSON.parse(fs.readFileSync(path.join(listDir(p), name), "utf8")), `${name} is a whole list`);
  assert.ok(copyTitled(p, "Cart") && copyTitled(p, "First writer"), "each copy is the list its write replaced");
});

test("journey: story restore lists the copies, refuses a broken or changed one, keeps the current list first, never touches the facts and reconciles", { timeout: 180000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart");
  stageMoves().legacyMove(lib("store").openStore(p.main), 1, "building", { branch: "feature/a-1-cart" }); // in work: the built fact then reads Checks
  for (const title of ["One", "Two", "Three"]) p.ok("set", "1", "--title", title);
  p.ok("fact", "1", "built", "--force", "test setup: no tool wrote it");
  assert.equal(p.item(1).stage, "checks");
  const listed = p.run("restore");
  assert.equal(listed.status, 0, listed.stderr);
  for (const name of copies(p)) assert.ok(listed.stdout.includes(name), `story restore lists ${name}`);

  const [broken, changed, good] = ["Cart", "One", "Two"].map((title) => copyTitled(p, title));
  fs.writeFileSync(path.join(listDir(p), broken), "{ not a list");
  const tampered = JSON.parse(fs.readFileSync(path.join(listDir(p), changed), "utf8"));
  tampered.items[0].details = "changed by hand";
  fs.writeFileSync(path.join(listDir(p), changed), JSON.stringify(tampered));
  const current = bytes(path.join(p.state, "stories.json"));
  for (const name of [broken, changed]) {
    const refused = p.run("restore", name);
    assert.notEqual(refused.status, 0, `${name} is refused`);
    assert.ok(bytes(path.join(p.state, "stories.json")).equals(current), "a refused restore leaves the list as it was");
  }

  const facts = bytes(path.join(p.state, "facts.jsonl"));
  const restored = p.run("restore", good);
  assert.equal(restored.status, 0, restored.stderr);
  assert.equal(p.item(1).title, "Two", "the copy's list is back");
  assert.equal(p.item(1).stage, "checks", "reconciled: the built fact after the copy is applied again");
  assert.ok(bytes(path.join(p.state, "facts.jsonl")).equals(facts), "facts.jsonl is never replaced");
  assert.ok(copies(p).some((name) => bytes(path.join(listDir(p), name)).equals(current)), "the list before the restore is kept as a copy");
  p.ok("add", "After the restore");
  assert.equal(p.id("After the restore"), 2, "no id handed out again");
});

// ---------- undo (Spec values 3)

/** #1 moved by facts: agent-started (To do → Building), built (Building → Checks); the clock an hour back */
function moved(t, env) {
  const p = storyProject(t, {}, env);
  const clock = clockOf(Date.now() - 60 * MIN);
  const store = storeOf(p, clock);
  add(store, { title: "Cart" });
  fact(store, 1, "agent-started", { role: "builder", branch: "feature/a-1-cart" });
  clock.now += MIN;
  fact(store, 1, "built", { branch: "feature/a-1-cart", commit: "abc1234" });
  assert.equal(p.item(1).stage, "checks");
  return { p, store, clock };
}
const forcedOf = (p) => p.facts().filter((one) => one.kind === "forced");

// ---------- a copy made before the format 28 update, restored after it (#1492)

const WISH = "Export the orders é";
/** A list from before format 28 with one open "still to do" line, and the name of its copy */
function beforeUpdate(t) {
  const p = storyProject(t);
  p.ok("add", "Cart é");
  const file = path.join(p.state, "stories.json");
  p.list = () => JSON.parse(fs.readFileSync(file, "utf8"));
  p.write = (list) => fs.writeFileSync(file, JSON.stringify(list));
  p.write({ ...p.list(), tracks: [{ id: "shop", name: "Shop", direction: "Where it goes", retiredAt: null, todo: [{ n: 1, text: WISH }] }] });
  p.ok("add", "Added later é"); // takes a copy of the list it replaces
  [p.copy] = fs.readdirSync(listDir(p)).filter((name) => name.endsWith(".json") && fs.readFileSync(path.join(listDir(p), name), "utf8").includes(WISH));
  p.restore = () => { const done = p.run("restore", p.copy); assert.equal(done.status, 0, done.stderr); };
  p.wishes = () => p.list().items.filter((one) => one.title === WISH);
  return p;
}
const updateList = (p) => lib("migrate-planning").migrate(p.state);

test("restore: a line the update already made an idea is not filed again, however often the copy comes back (#1492)", { timeout: 180000 }, (t) => {
  const p = beforeUpdate(t);
  updateList(p);
  const [made] = p.wishes();
  p.restore();
  p.restore();
  assert.deepEqual(p.wishes().map((one) => one.id), [made.id]);
});

test("restore: the idea of a line, ended since the update, does not come back open (#1492)", { timeout: 180000 }, (t) => {
  const p = beforeUpdate(t);
  updateList(p);
  const list = p.list();
  Object.assign(list.items.find((one) => one.title === WISH), { resolution: { kind: "dropped", reason: "no", by: "you", at: new Date().toISOString() }, doneAt: new Date().toISOString() });
  p.write(list);
  p.restore();
  assert.deepEqual(p.wishes().map((one) => one.resolution?.kind), ["dropped"]);
});

test("restore: an idea of another track with the same words does not swallow a line (#1492)", { timeout: 180000 }, (t) => {
  const p = beforeUpdate(t);
  p.ok("idea", WISH);
  const list = p.list();
  Object.assign(list.items.find((one) => one.title === WISH), { by: "claude", track: "other" });
  p.write(list);
  p.restore();
  assert.deepEqual(p.wishes().map((one) => one.track).sort(), ["other", "shop"]);
});

/** The wish changed as time or hand would after the update; `archive`: the daily run moves its texts out a month on */
function since(p, change, { archive = false } = {}) {
  const list = p.list();
  change(list.items.find((one) => one.title === WISH), list);
  p.write(list);
  if (archive) assert.equal(lib("archive").run(lib("store").openStore(p.main, { now: () => Date.now() + 40 * DAY }), { days: 30 }), 1);
}
const dropped = (wish) => Object.assign(wish, { resolution: { kind: "dropped", reason: "no", by: "you", at: new Date().toISOString() }, doneAt: new Date().toISOString() });
const put = (wish) => Object.assign(wish, { resolution: { kind: "put into", to: 1, by: "you", at: new Date().toISOString() }, doneAt: new Date().toISOString() });
// `claude`: a story by claude added after the copy stands before the idea, so the idea is not the first one compared
const STATES = [
  { name: "ended and archived", claude: true, kind: "dropped", make: (p) => since(p, dropped, { archive: true }) },
  { name: "archived, with text added to its row since", kind: "dropped", make: (p) => { since(p, dropped, { archive: true }); since(p, (wish) => { wish.details = "More é"; }); } },
  { name: "archived, its archive files gone", claude: true, kind: "dropped", make: (p) => { since(p, dropped, { archive: true }); for (const file of ["archive.jsonl", path.join("backups", "archive.jsonl")]) fs.rmSync(path.join(p.state, file)); } },
  { name: "open with its details emptied", claude: true, make: (p) => since(p, (wish) => { wish.details = ""; }) },
  { name: "put into another story", kind: "put into", make: (p) => since(p, put) },
];
for (const state of STATES) {
  test(`restore: the idea of a line, ${state.name}, is not filed again (#1492)`, { timeout: 180000 }, (t) => {
    const p = beforeUpdate(t);
    if (state.claude) since(p, (wish, list) => { list.items.find((one) => one.title === "Added later é").by = "claude"; });
    updateList(p);
    state.make(p);
    p.restore();
    assert.deepEqual(p.wishes().map((one) => one.resolution?.kind), [state.kind]);
  });
}

test("restore: a damaged list, or a copy made after the update, gives the line's idea once (#1492)", { timeout: 180000 }, (t) => {
  const p = beforeUpdate(t);
  updateList(p);
  const before = copies(p);
  p.ok("add", "After the update é"); // takes a copy of the converted list
  const [later] = copies(p).filter((name) => !before.includes(name));
  assert.equal(p.run("restore", later).status, 0);
  assert.equal(p.wishes().length, 1);
  fs.writeFileSync(path.join(p.state, "stories.json"), "{ broken");
  p.restore();
  assert.equal(p.wishes().length, 1);
});
