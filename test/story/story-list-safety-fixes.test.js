// Switch must part B, fix round 1 (story #376, the card review and the security review of e8a3752): undo and restore
// refused when the call log names an agent; a restore keeps the stories the copy lacks unless a removed or merged-into
// fact names them; the daily copies listed and restorable; a refused move on one story never blocks a command on
// another; links under backups/list never followed; a copy that fails never fails the write; a copy that cannot be read
// is a refusal line; the stale agent counted from when the watcher last saw it running.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");

const lib = (name) => require(path.join(ROOT, "scripts", "story", `${name}.js`));
const MIN = 60000;
const LIMIT = { timeout: 180000 };
const NOON = new Date(2026, 10, 10, 12, 0, 0).getTime();

const storeOf = (p, clock) => lib("store").openStore(p.main, { now: () => clock.now });
const ok = (result) => { assert.ok(result && !result.error, result?.error); return result; };
const add = (store, fields) => ok(store.change((list) => lib("stories").addStory(list, { doneWhen: ["it works"], ...fields }, { by: "you", now: store.now() }))).item.id;
const set = (store, id, fields) => ok(store.change((list) => lib("stories").setStory(list, String(id), fields, { by: "you", now: store.now() })));
const fact = (store, id, kind, data, by = "hook") => ok(store.record({ story: String(id), kind, by, data }));
const listDir = (p) => path.join(p.state, "backups", "list");
const forcedOf = (p) => p.facts().filter((one) => one.kind === "forced");
const tempDir = (t, label) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `trickster ${label} é ü `));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* left in temp */ } });
  return dir;
};

/** #1 moved by facts To do → Building → Checks, the clock an hour back */
function moved(t) {
  const p = storyProject(t);
  const clock = { now: Date.now() - 60 * MIN };
  const store = storeOf(p, clock);
  add(store, { title: "Cart" });
  fact(store, 1, "agent-started", { role: "builder", branch: "feature/a-1-cart" });
  clock.now += MIN;
  fact(store, 1, "built", { branch: "feature/a-1-cart", commit: "abc1234" });
  return { p, store, clock };
}

// ---------- security must-fix 1: the call log decides for undo and restore too

const callsOf = (p) => path.join(p.state, lib("call-log").FILE);
const logged = (p, agent, cmd = null, ago = 1000) => fs.appendFileSync(callsOf(p), `${JSON.stringify({ at: new Date(Date.now() - ago).toISOString(), agent, cwd: p.main, cmd })}\n`);

test("call log: the hook keeps story undo and story restore text, and a logged undo or restore matches its own CLI call", () => {
  const { storyText, matches } = lib("call-log");
  assert.deepEqual(storyText("trickster story undo 3"), ["story undo 3"]);
  assert.deepEqual(storyText("trickster story restore 2026-11-10.json"), ["story restore 2026-11-10.json"]);
  assert.ok(matches("story undo #3", ["undo", "3"]));
  assert.ok(matches("story restore daily/2026-11-10.json", ["restore", "daily/2026-11-10.json"]));
  assert.ok(!matches("story undo 4", ["undo", "3"]), "another story's undo is not this call");
});

// #438 Fix 7: story undo is gone, so its call-log windows and its stage lock have nothing left to hold; the restore window is the next tests.

test("restore: a copy is refused when the call log's latest call in the window is an agent's; the list stays", LIMIT, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart");
  p.ok("set", "1", "--title", "Cart page");
  const [copy] = fs.readdirSync(listDir(p)).filter((name) => name.endsWith(".json"));
  logged(p, "test-writer");
  const refused = p.run("restore", copy);
  assert.equal(refused.status, 1, refused.stdout);
  assert.match(refused.stderr, /subagent|agent/i);
  assert.equal(p.item(1).title, "Cart page");
});

test("restore: a copy made before the format 28 update is converted, and takes no id of a story added after it (#1492)", LIMIT, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart é");
  const file = path.join(p.state, "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  Object.assign(list.items[0], { nextUp: "then the totals é", release: "p1", milestone: "v-one é" });
  list.tracks = [{ id: "shop", name: "Shop", direction: "Where it goes", retiredAt: null, todo: [{ n: 1, text: "Export the orders é" }] }];
  list.foreign = [{ ref: "b-9", title: "Other clone work é", pr: 5 }];
  fs.writeFileSync(file, JSON.stringify(list));
  p.ok("add", "Added later é"); // takes a copy of the list it replaces, old fields and all
  const [copy] = fs.readdirSync(listDir(p)).filter((name) => name.endsWith(".json") && fs.readFileSync(path.join(listDir(p), name), "utf8").includes("Export the orders"));
  const restored = p.run("restore", copy);
  assert.equal(restored.status, 0, restored.stderr);
  const after = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.deepEqual(after.items.map((one) => one.title).sort(), ["Added later é", "Cart é", "Export the orders é"]);
  assert.equal(new Set(after.items.map((one) => one.id)).size, 3);
  const cart = after.items.find((one) => one.title === "Cart é");
  assert.deepEqual([cart.nextUp, cart.release, cart.milestone, after.foreign, after.tracks[0].todo], [undefined, undefined, undefined, undefined, undefined]);
  const notes = JSON.stringify(cart.log);
  for (const text of ["Next up was: then the totals é", "Release priority was: p1", "Milestone was: v-one é"]) assert.ok(notes.includes(text), notes);
});

// ---------- security high 2: a restore keeps the stories the copy lacks

test("restore: a story added after the copy stays listed and is named; one removed after the copy does not come back", LIMIT, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart");
  p.ok("add", "Old idea");
  p.ok("set", "1", "--title", "Cart page");
  const [copy] = fs.readdirSync(listDir(p)).filter((name) => name.endsWith(".json")).sort().slice(-1);
  p.ok("add", "Later");
  require("../../scripts/story/store").openStore(p.main).change((list) => require("../../scripts/story/stories").removeStory(list, "2"));
  const restored = p.run("restore", copy);
  assert.equal(restored.status, 0, restored.stderr);
  assert.equal(p.item(1).title, "Cart", "the copy's list is back");
  assert.equal(p.item(3)?.title, "Later", "the story added after the copy is kept");
  assert.match(restored.stdout, /#3\b/, "the restore says which story it kept");
  assert.equal(p.item(2), undefined, "a story removed after the copy stays removed");
});

// ---------- card review 2 and security low 5: the daily copies

test("restore: a daily copy is listed as daily/<day>.json and restored", LIMIT, (t) => {
  const p = storyProject(t);
  const clock = { now: NOON };
  const store = storeOf(p, clock);
  add(store, { title: "Cart" });
  set(store, 1, { title: "Cart page" });
  const day = fs.readdirSync(path.join(listDir(p), "daily"))[0];
  const listed = p.run("restore");
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, new RegExp(`daily/${day.replace(/\./g, "\\.")}`));
  const restored = p.run("restore", `daily/${day}`);
  assert.equal(restored.status, 0, restored.stderr);
  assert.equal(p.item(1).title, "Cart");
});

// ---------- card review 3: a refused automatic move on one story never blocks another story's command

test("rules: an open refused move on #1 does not block story resolve 2", LIMIT, (t) => {
  const p = storyProject(t);
  const store = storeOf(p, { now: Date.now() });
  add(store, { title: "One" });
  add(store, { title: "Two" });
  fact(store, 1, "hold", {});
  store.record({ story: "1", kind: "unhold", by: "hook", data: { stage: "done" } });
  assert.notEqual(p.item(1).stage, "done", "the automatic Done is refused");
  const resolved = p.run("end", "2", "dropped", "--why", "not needed");
  assert.equal(resolved.status, 0, resolved.stderr);
  assert.equal(p.item(2).stage, "done");
  assert.notEqual(p.item(1).stage, "done", "#1's refused move stays refused");
});

// ---------- security medium 3: links under backups are never followed

test("copies: a junction at backups/list takes no copy, warns, and removes nothing in its target", LIMIT, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart");
  const target = tempDir(t, "link target");
  for (let n = 0; n < 60; n += 1) fs.writeFileSync(path.join(target, `keep-${String(n).padStart(2, "0")}.json`), "{}");
  fs.rmSync(listDir(p), { recursive: true, force: true });
  fs.mkdirSync(path.dirname(listDir(p)), { recursive: true });
  fs.symlinkSync(target, listDir(p), "junction");
  const done = p.run("set", "1", "--title", "Cart page");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.item(1).title, "Cart page", "the write itself goes on");
  assert.match(done.stderr, /link/i, "a warning names the link");
  assert.equal(fs.readdirSync(target).length, 60, "nothing written or removed through the link");
});

// ---------- security low 6: a copy that fails never fails the write

test("copies: a copy that cannot be written warns and the write goes on", LIMIT, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart");
  fs.rmSync(listDir(p), { recursive: true, force: true });
  fs.mkdirSync(path.dirname(listDir(p)), { recursive: true });
  fs.writeFileSync(listDir(p), "a file where the copies go");
  const done = p.run("set", "1", "--title", "Cart page");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.item(1).title, "Cart page");
  assert.match(done.stderr, /cop(y|ies)/i, "a warning says the copy was not taken");
});

// ---------- security low 7: a copy that cannot be read is a refusal line

test("restore: a copy that cannot be read is refused with one line, never a stack", LIMIT, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart");
  fs.mkdirSync(path.join(listDir(p), "gone.json"), { recursive: true });
  const refused = p.run("restore", "gone.json");
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /gone\.json/);
  assert.doesNotMatch(refused.stderr, /\n\s+at /, "no stack");
});

// ---------- security low 4: the 10 minutes run from when the watcher last saw the agent running

test("stale agent: an agent the watcher saw running is cleared only 10 minutes after it left the running agents", LIMIT, (t) => {
  const gh = tempDir(t, "gh");
  fs.writeFileSync(path.join(gh, "gh.json"), "[]");
  const p = storyProject(t, {}, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(gh, "gh.json") });
  const store = storeOf(p, { now: Date.now() - 20 * MIN });
  add(store, { title: "Long build" });
  fact(store, 1, "agent-started", { role: "builder", branch: "feature/a-1-long-build" });
  const agentsFile = path.join(p.state, "agents-active.json");
  fs.writeFileSync(agentsFile, JSON.stringify([{ role: "builder", job: "#1 Long build", since: new Date(Date.now() - 20 * MIN).toISOString() }]));
  assert.equal(p.run("watch", "--once").status, 0);
  fs.writeFileSync(agentsFile, "[]");
  const watched = p.run("watch", "--once");
  assert.equal(watched.status, 0, watched.stderr);
  assert.equal(p.item(1).agent, "builder", "seen running a moment ago: not cleared");
  assert.equal(p.facts().filter((one) => one.kind === "agent-stopped").length, 0);
});

// ---------- fix round 2

test("fact-guard: a subagent's command naming the dashboard's token or its file is refused", () => {
  const { refusal } = require(path.join(ROOT, "scripts", "hooks", "fact-guard.js"));
  assert.ok(refusal('curl -X POST -H "x-trickster-token: abc" http://127.0.0.1:4000/api/stories/1/undo'));
  assert.ok(refusal("cat .trickster/dashboard.json"));
  assert.equal(refusal("git status"), null);
});

test("copies: a file link at manifest.jsonl is never written through", LIMIT, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart");
  p.ok("set", "1", "--title", "Cart page");
  const outside = path.join(tempDir(t, "manifest target"), "elsewhere.txt");
  fs.writeFileSync(outside, "keep\n");
  const manifest = path.join(listDir(p), "manifest.jsonl");
  fs.rmSync(manifest, { force: true });
  try { fs.symlinkSync(outside, manifest, "file"); } catch (error) { if (error.code === "EPERM") return t.skip("this account cannot make file links"); throw error; }
  const done = p.run("set", "1", "--title", "Cart page two");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(fs.readFileSync(outside, "utf8"), "keep\n", "nothing appended through the link");
  assert.match(done.stderr, /link/i);
});
