// docs/specs/story-three-things.md, value 8, journey three-update (#1192): `trickster update` turns main stories and parts
// into ideas, stories and tracks, counts them, and keeps the way back. Rows: story-three-things-data.md, "Conversion".
// The project, its list of format 4 (config format 22) and its state are made up and lie in a temp folder.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, PIN, ROOT, DEV_CHANNEL, copyTree, gitIn } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { at, story, track } = require("../helpers/old-list");

const T = { timeout: 300000 };
const OLD = 22, OLD_VERSION = "0.1.3";
const raw = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null), read = (file) => JSON.parse(raw(file));
const main = (id, title, more = {}) => story(id, title, { level: "main", ...more });
const part = (id, title, parent, more = {}) => story(id, title, { parent, ...more });
const branch = (name, pr = null) => ({ link: { branch: name, pr } });
const task = (text) => ({ id: 1, type: "task", text, done: false, at: at(2), serves: 1 });
const ended = (kind, more = {}) => ({ resolution: { kind, by: "you", at: at(6), ...more }, doneAt: at(6) });

const items = () => [
  main(10, "Built cart", { done: 4 }), part(11, "Cart form", 10, { done: 3 }),
  main(20, "Own branch", branch("feature/own")), part(21, "Own branch part", 20),
  main(30, "Specs only", branch("feature/specs", 3)), part(31, "Specs part", 30),
  main(40, "Code merged", branch(undefined)), part(41, "Merged part", 40, { done: 3 }), part(42, "Open part", 40),
  main(50, "Nothing merged"), part(51, "Plain part", 50), part(52, "Started part", 50, branch("feature/part")),
  part(53, "Wish under a main", 50, { idea: true }),
  main(60, "Only a theme"),
  story(70, "Idea with parts", { idea: true }), part(71, "Part of an idea", 70),
  story(80, "Held in words", { hold: { reason: "waits for the fair", at: at(2) } }),
  story(81, "Held by a done story", { hold: { reason: "after the cart", at: at(2) }, after: [{ id: 11 }] }),
  story(82, "Tagged", { tag: "ux", milestone: "v1", note: { text: "Check the colours", at: at(2) } }),
  story(83, "Double", ended("duplicate", { to: 82 })), story(84, "Unwanted", ended("wont-do", { reason: "too big" })),
  story(85, "Parked", ended("parked", { until: "2027-01-01" })), story(86, "Moved away", ended("moved", { to: 82 })),
  story(87, "With a report", { steps: [task("builder: built the cart")], nextStep: 2 }),
  story(88, "Done with a line", { done: 4, steps: [task("Print it too")], nextStep: 2 }),
  story(89, "Loose end"),
  main(90, "Two rows", branch("feature/two")), part(91, "Two rows done part", 90, { done: 3 }), part(92, "Two rows open part", 90),
  story(93, "Running", { agent: "builder", ...branch("feature/running", 9) }),
];

/** An old project at format 22: list format 4, one track "General" */
function oldProject(t) {
  const config = minimalConfig({ version: OLD, trickster: undefined, ...DEV_CHANNEL, branches: { base: "main" } });
  const p = project(t, { config });
  p.config = path.join(p.main, "trickster.config.json");
  p.state = path.join(p.main, ".trickster");
  p.file = (name) => path.join(p.state, name);
  fs.mkdirSync(p.file("pkg"), { recursive: true });
  // the only merged PR of #30 held a spec: its files are read from git by the merge commit
  gitIn(p.main, "switch", "-q", "-c", "feature/specs");
  fs.mkdirSync(path.join(p.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(p.main, "docs", "specs", "thirty.md"), "spec\n");
  p.git("add", "-A"); p.git("commit", "-qm", "spec"); p.git("switch", "-q", "main");
  p.git("merge", "-q", "--no-ff", "-m", "Merge pull request #3", "feature/specs");
  const sha = p.git("rev-parse", "HEAD").trim();
  const list = { version: 4, next: 94, items: items().map((one, n) => ({ ...one, order: one.inbox ? undefined : n + 1, ...(one.id === 89 ? { track: "general" } : {}) })),
    foreign: [], inboxRepaired: true, tracks: [track("general", "General", [89])].map(({ stories, ...one }) => one), needs: [] };
  fs.writeFileSync(p.file("stories.json"), `${JSON.stringify(list, null, 2)}\n`);
  fs.writeFileSync(p.file("facts.jsonl"), `${JSON.stringify({ ts: at(4), story: "30", kind: "merged", by: "watcher", via: "tool", data: { pr: 3, sha } })}\n`);
  fs.writeFileSync(p.file("format.json"), JSON.stringify({ format: OLD, version: OLD_VERSION }));
  fs.writeFileSync(p.file(path.join("pkg", "current.json")), JSON.stringify({ version: OLD_VERSION, at: at(1) }));
  p.list = () => read(p.file("stories.json"));
  p.item = (id) => p.list().items.find((one) => one.id === id);
  return p;
}

const run = (pkg, p, args, env = {}) => spawnSync(process.execPath, [path.join(pkg, "bin", "trickster.js"), ...args], {
  cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 180000, env: { ...process.env, ...env },
});
const updated = (p, src) => { const done = run(ROOT, p, ["update", "--source", src.dir]); assert.equal(done.status, 0, done.stdout + done.stderr); return done; };

test("journey three-update: every row of the conversion is applied, the first that fits wins, the counts are printed and running work is the same", T, (t) => {
  const p = oldProject(t);
  const before = p.list().items;
  const done = updated(p, sourceRepo(t));
  assert.equal(read(p.config).version, OLD, "nothing in the config is replaced: its number stays");
  assert.equal(p.list().version, 5, "list format 5");
  const item = p.item;
  const open = (id) => !item(id).resolution && !item(id).inbox && !item(id).doneAt;
  const logged = (id, pattern) => assert.match(JSON.stringify(item(id).log), pattern, `#${id}'s log`);
  const lineIn = (host, from) => (item(host).steps || []).filter((step) => step.from === from);

  assert.deepEqual(p.list().items.map((one) => one.id).sort((a, b) => a - b), before.map((one) => one.id), "no entry lost or doubled");
  assert.match(done.stdout, new RegExp(`\\b${before.length} entries before and after\\b`));
  assert.deepEqual(p.list().items.filter((one) => one.inbox).map((one) => one.id), [53, 70], "ideas by themselves");
  assert.equal(p.list().items.some((one) => one.parent !== undefined && one.parent !== null && !one.resolution), false, "no open entry has a parent");

  assert.equal(item(10).resolution?.kind, "done");
  logged(11, /was part of #10: Built cart/);
  for (const id of [20, 21, 30, 90, 92]) assert.ok(open(id), `#${id} stays an open story`);
  assert.equal(item(91).resolution?.kind, "done", "two rows fit #90: the first wins, it stays open");
  assert.equal(item(40).resolution?.kind, "done", "a main with a merged part is done");
  assert.ok(open(42) && item(42).order > item(30).order && item(42).order < item(50).order, "its open part is a story in its place");
  for (const [id, host] of [[31, 30], [51, 50]]) {
    assert.equal(item(id).resolution?.kind, "put into", `#${id} became a line`);
    assert.equal(lineIn(host, id).length, 1, `#${host} has the line from #${id}`);
  }
  assert.ok(open(50) && open(52), "a started part stays a story");
  assert.equal(item(60).resolution?.kind, "dropped");
  assert.match(item(60).resolution.reason, /was a theme/);
  logged(53, /was part of #50/);
  assert.ok(item(70).inbox && open(71), "an idea with parts stays one, its part is a story");
  assert.match(String(item(80).hold?.ask), /^\d{4}-\d{2}-\d{2}$/, "a hold in words asks");
  assert.equal(item(81).hold ?? null, null, "a hold of a done story is cleared");
  for (const value of [/ux/, /v1/, /Check the colours/]) logged(82, value);
  for (const gone of ["tag", "milestone", "note"]) assert.equal(item(82)[gone] ?? null, null, gone);
  assert.deepEqual([83, 86, 84, 85].map((id) => [item(id).resolution.kind, item(id).resolution.at]), [["put into", at(6)], ["put into", at(6)], ["dropped", at(6)], ["dropped", at(6)]]);
  assert.equal(item(84).resolution.reason, "too big");
  assert.deepEqual(item(87).steps.filter((step) => !step.done && !step.resolution), [], "a report is no line");
  logged(87, /built the cart/);
  assert.match(JSON.stringify(item(88).steps), /before the update/);
  logged(88, /before the update/);
  assert.equal(item(89).track ?? null, null);
  assert.equal(p.list().tracks.some((one) => one.id === "general" && !one.retiredAt), false, "the track General is gone");
  assert.deepEqual([item(93).agent, item(93).link.branch, item(93).link.pr], ["builder", "feature/running", 9], "running work is the same");
});

/** A preload for the update's process only: the conversion loses an entry */
function fault(p) {
  const file = path.join(p.dir, "fault.js");
  fs.writeFileSync(file, `let mod = null;
try { mod = require(${JSON.stringify(path.join(ROOT, "scripts", "story", "three-things-migration.js"))}); } catch { mod = null; }
if (mod && process.env.THREE_FAULT) {
  const real = mod.convert;
  mod.convert = (...args) => { const made = real(...args); return { ...made, items: made.items.slice(1) }; };
}
`);
  return { THREE_FAULT: "lose", NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${file.replace(/\\/g, "/")}"`.trim() };
}

/** The package of the older version saved in the clone: version 0.1.3, config format 22 */
function olderCopy(p) {
  const { hashDir } = require("../../hooks/pinned");
  const copy = p.file(path.join("pkg", `v${OLD_VERSION}`));
  for (const one of ["bin", "scripts", "hooks", "agents", "skills", "rules", ".claude-plugin", "package.json"]) copyTree(path.join(ROOT, one), path.join(copy, one));
  const patch = (file, from, to) => {
    const text = fs.readFileSync(path.join(copy, file), "utf8");
    assert.match(text, from, `fixture patch: ${from} not in ${file}`);
    fs.writeFileSync(path.join(copy, file), text.replace(from, to));
  };
  for (const file of ["package.json", path.join(".claude-plugin", "plugin.json")]) patch(file, new RegExp(`"version": "${PIN.replace(/\./g, "\\.")}"`), `"version": "${OLD_VERSION}"`);
  patch(path.join("scripts", "lib", "config.js"), /const FORMAT = \d+;/, `const FORMAT = ${OLD};`);
  fs.writeFileSync(p.file(path.join("pkg", `v${OLD_VERSION}.json`)), JSON.stringify({ version: OLD_VERSION, commit: "0".repeat(40), sha256: hashDir(copy) }));
  return copy;
}

test("journey three-update: a count that differs puts the old state back, and the older version brings back the old list", T, (t) => {
  const p = oldProject(t);
  const older = olderCopy(p);
  const src = sourceRepo(t);
  const before = raw(p.file("stories.json"));
  const config = fs.readFileSync(p.config, "utf8");
  const lost = run(ROOT, p, ["update", "--source", src.dir], fault(p));
  assert.notEqual(lost.status, 0, `an entry was lost and the update still passed:\n${lost.stdout}`);
  assert.match(lost.stdout + lost.stderr, /entries/, "it says which count");
  assert.equal(raw(p.file("stories.json")), before, "the old state is back");

  updated(p, src);
  assert.equal(p.list().version, 5);
  fs.writeFileSync(p.config, config); // the config PR of the update, reverted
  assert.equal(run(ROOT, p, ["update", "--rollback"]).status, 0); const back = run(older, p, ["update"]); // --rollback: the only way back (#1253)
  assert.equal(back.status, 0, back.stdout + back.stderr);
  assert.equal(raw(p.file("stories.json")), before, "the old list is back");
});
