// docs/specs/story-list-line.md, value 9, journey list-update (#1191): `trickster update` turns the old list and plan.json
// into one list with a line, counts it, and keeps the way back. Rows: story-list-line-data.md, "Conversion". The project,
// its stories and its state are made up and lie in a temp folder.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, PIN, ROOT, DEV_CHANNEL, copyTree } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { at, story, track, batch, writeOld } = require("../helpers/old-list");

const T = { timeout: 300000 };
const { FORMAT } = require("../../scripts/lib/config");
const OLD = 21, OLD_VERSION = "0.1.3"; // the format before one list (#1191); the update also runs 23 (#1192)
const raw = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null), read = (file) => JSON.parse(raw(file));
const items = () => [
  story(1, "Cart page", { level: "main", feature: true, done: 4 }),
  story(2, "Checkout", { level: "main", feature: true }),
  story(3, "Checkout form", { parent: 2 }),
  story(4, "Price rounding", { done: null }), // done with no doneAt: its merged fact says when
  story(5, "Print receipt"),
  story(6, "Broken build", { tag: "ship-blocker" }),
  story(7, "Wishlist wish", { idea: true }), // listed in the batch: stays an idea
  story(8, "Wishlist button", { parent: 7 }),
  story(9, "Shop front", { level: "main" }),
  story(10, "Gift cards"),
  story(11, "Shop banner", { parent: 9 }), // in no track list
  story(12, "Shop help page", { parent: 9 }), // in a track of its own
  story(13, "Coupons"),
  story(14, "Dark theme wish", { idea: true }),
  story(15, "Checkout address", { parent: 2, done: 5 }),
  story(16, "Loose fonts"),
  { ...story(17, "Returns", { level: "main" }), link: { pr: 8, branch: "feature/returns" } }, // merged, not resolved: the view says so
];
const open = () => batch([1, 2, 4, 7, 5, 17], { changes: [{ type: "joined", id: 5, why: "a customer asked", at: at(5) }] });
const plan = () => ({ version: 1,
  tracks: [track("shop", "Shop", [10, 9, 999]), track("docs", "Docs", [12]), track("old-r1", "Old", [], at(2))],
  needs: [{ n: 1, text: "Pick a colour", story: 13, by: "claude", at: at(2) }],
  goal: { next: 3, steps: [{ n: 1, text: "Coupons first", story: 13, pr: null, state: "", done: false }, { n: 2, text: "Ask about shipping", story: null, pr: null, state: "", done: false }] } });
const facts = [{ ts: at(4), story: "4", kind: "merged", by: "watcher", via: "tool", data: { pr: 7 } }, { ts: at(5), story: "17", kind: "merged", by: "watcher", via: "tool", data: { pr: 8 } }];

/** An old project at the format before, run by trickster 0.1.3 */
function oldProject(t, { list = items(), batch: night = open(), plan: tracks = plan() } = {}) {
  const config = minimalConfig({ version: OLD, trickster: undefined, ...DEV_CHANNEL, branches: { base: "main" } });
  const p = project(t, { config });
  p.config = path.join(p.main, "trickster.config.json");
  p.state = writeOld(p.main, { items: list, batch: night, plan: tracks, facts, format: OLD, version: OLD_VERSION });
  p.file = (name) => path.join(p.state, name);
  fs.writeFileSync(p.file("view.json"), JSON.stringify({ at: at(5), prs: { 8: { state: "MERGED", branch: "feature/returns", mergedAt: at(5) } }, branches: {} }));
  fs.mkdirSync(p.file("pkg"), { recursive: true });
  fs.writeFileSync(p.file(path.join("pkg", "current.json")), JSON.stringify({ version: OLD_VERSION, at: at(1) }));
  p.list = () => read(p.file("stories.json"));
  p.item = (id) => p.list().items.find((one) => one.id === id);
  p.saved = () => [raw(p.file("stories.json")), raw(p.file("plan.json"))];
  return p;
}

const run = (pkg, p, args, env = {}) => spawnSync(process.execPath, [path.join(pkg, "bin", "trickster.js"), ...args], {
  cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 180000, env: { ...process.env, ...env },
});
const update = (p, src, env) => run(ROOT, p, ["update", "--source", src.dir], env);
const updated = (p, src) => { const done = update(p, src); assert.equal(done.status, 0, done.stdout + done.stderr); return done; };
/** The ids above the line, in the one order */
const above = (list) => list.items.filter((item) => !item.inbox && item.order < list.line.order).sort((a, b) => a.order - b.order).map((item) => item.id);
const inOrder = (ids, list) => ids.map((id) => list.indexOf(id)).every((place, n, all) => place >= 0 && (n === 0 || place > all[n - 1]));

test("journey list-update: the old batch, tracks, parts, notes and typed steps become one list with a line, and the counts are printed", T, (t) => {
  const p = oldProject(t);
  const before = p.list().items.map((item) => item.id);
  const done = updated(p, sourceRepo(t));
  const list = p.list();
  const item = p.item;

  assert.equal(list.version, 5, "list format 5");
  assert.equal(read(p.config).version, OLD, "nothing in the config is replaced: its number stays");
  assert.equal(fs.existsSync(p.file("plan.json")), false, "plan.json is gone");
  for (const gone of ["batch", "lastBatch", "trackPlacement"]) assert.equal(Object.hasOwn(list, gone), false, gone);

  const ids = list.items.map((one) => one.id);
  assert.deepEqual(before.filter((id) => !ids.includes(id)), [], "no entry lost");
  assert.equal(new Set(ids).size, ids.length, "no entry doubled");
  const placed = list.items.filter((one) => !one.inbox);
  assert.ok(placed.every((one) => Number.isInteger(one.order)), "every entry that is no idea has a whole number");
  assert.equal(new Set(placed.map((one) => one.order)).size, placed.length, "no number twice");
  assert.ok(list.items.filter((one) => one.inbox).every((one) => one.order === undefined || one.order === null), "ideas have no place");

  const top = above(list);
  assert.equal(top[0], 6, "the open ship-blocker is first");
  assert.ok(inOrder([1, 2, 3, 4, 8, 5], top), `the batch's order, parts with their main story, a listed idea's part at its place: ${top}`);
  assert.deepEqual([...top].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 8, 13, 15, 17], "above the line: blockers, the batch, the story of a typed step");
  assert.equal(item(7).inbox, true, "the listed idea stays an idea");
  assert.match(done.stdout, /#7\b/, "and is named");
  const below = placed.filter((one) => one.order > list.line.order).sort((a, b) => a.order - b.order).map((one) => one.id);
  assert.ok(inOrder([10, 9, 16], below), `tracks in their order, then the others: ${below}`);
  assert.ok(below.indexOf(11) > below.indexOf(9) && below.indexOf(11) < below.indexOf(16), `a main story's part comes with it: ${below}`);

  assert.deepEqual([list.line.goal, list.line.at], ["Safe carts", at(3)]);
  assert.equal(item(5).joined?.why, "a customer asked");
  assert.equal(item(5).joined?.at, at(5));
  assert.deepEqual([10, 9, 12, 11, 16].map((id) => item(id).track ?? null), ["shop", "shop", "docs", null, null], "a part keeps its own track; a part in no list gets none");
  assert.deepEqual(list.tracks.map((one) => [one.id, one.name, one.direction, Boolean(one.retiredAt)]),
    [["shop", "Shop", "Where Shop goes", false], ["docs", "Docs", "Where Docs goes", false], ["old-r1", "Old", "Where Old goes", true]]);
  assert.match(done.stdout, /999/, "a number in a track list without an entry is named");
  assert.deepEqual(list.needs.map((one) => [one.n, one.text, one.story]), [[1, "Pick a colour", 13]]);
  assert.equal(list.items.find((one) => one.title === "Ask about shipping")?.inbox, true, "a typed step with a text only is an idea");

  const line = /Story list: (\d+) entries before and after; (\d+) stories and (\d+) ideas open\. The line: (\d+) open above it, same order; (\d+) of (\d+) done\. Older copy: (.+)/.exec(done.stdout);
  assert.ok(line, `the counts are printed:\n${done.stdout}`);
  assert.equal(line[5], "3", "done since the batch began: #1, #4 (no doneAt) and #17 (merged, no resolution); a part counts nowhere");
  assert.match(run(ROOT, p, ["story", "line"]).stdout, /5 of 10 done/, "after step 23 a part stands alone and #2, done by its merged part, counts (#1192)");
  assert.ok(fs.existsSync(line[7].trim()), `the older copy it names: ${line[7]}`);
});

/** A preload for the update's process only: the conversion loses an entry ("lose"), or the process ends before the save ("die") */
function fault(p) {
  const file = path.join(p.dir, "fault.js");
  fs.writeFileSync(file, `let oneList = null;
try { oneList = require(${JSON.stringify(path.join(ROOT, "scripts", "story", "one-list.js"))}); } catch { oneList = null; }
if (oneList && process.env.ONE_LIST_FAULT) {
  const real = oneList.convert;
  oneList.convert = (...args) => {
    if (process.env.ONE_LIST_FAULT === "die") process.exit(9);
    const made = real(...args);
    return { ...made, items: made.items.slice(1) };
  };
}
`);
  return (kind) => ({ ONE_LIST_FAULT: kind, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${file.replace(/\\/g, "/")}"`.trim() });
}

test("journey list-update: a count that differs puts the old state back and names it; a process that dies before the save leaves it too", T, (t) => {
  const p = oldProject(t);
  const src = sourceRepo(t);
  const env = fault(p);
  const before = p.saved();

  const lost = update(p, src, env("lose"));
  assert.notEqual(lost.status, 0, `an entry was lost and the update still passed:\n${lost.stdout}`);
  assert.match(lost.stdout + lost.stderr, /entries/, "it says which count");
  assert.deepEqual(p.saved(), before, "the old list and plan.json are back");
  assert.equal(read(p.config).version, OLD, "the config too");

  const died = update(p, src, env("die"));
  assert.equal(died.status, 9, died.stdout + died.stderr);
  assert.deepEqual(p.saved(), before, "nothing saved before the process ended");
  updated(p, src);
  assert.equal(p.list().version, 5, "the next update recovers and converts");
});

test("journey list-update: no batch gives no line, no plan.json no tracks; an unreadable plan.json refuses the update by name", T, (t) => {
  const src = sourceRepo(t);
  const noBatch = oldProject(t, { batch: null });
  updated(noBatch, src);
  assert.equal(noBatch.list().version, 5);
  assert.equal(noBatch.list().line ?? null, null, "no open batch: no line");

  const noPlan = oldProject(t, { plan: null });
  updated(noPlan, src);
  assert.deepEqual(noPlan.list().tracks ?? [], []);
  assert.ok(noPlan.list().items.every((one) => !one.track));

  const broken = oldProject(t, { plan: "{ not json" });
  const before = broken.saved();
  const refused = update(broken, src);
  assert.notEqual(refused.status, 0, refused.stdout);
  assert.match(refused.stdout + refused.stderr, /plan\.json/);
  assert.deepEqual(broken.saved(), before);
});

/** The package of the older version saved in the clone, as its own update left it: version 0.1.3, one format less */
function olderCopy(p) {
  const { hashDir } = require("../../hooks/pinned");
  const copy = p.file(path.join("pkg", `v${OLD_VERSION}`));
  for (const part of ["bin", "scripts", "hooks", "agents", "skills", "rules", ".claude-plugin", "package.json"]) copyTree(path.join(ROOT, part), path.join(copy, part));
  const patch = (file, from, to) => {
    const text = fs.readFileSync(path.join(copy, file), "utf8");
    assert.ok(text.includes(from), `fixture patch: ${from} not in ${file}`);
    fs.writeFileSync(path.join(copy, file), text.replace(from, to));
  };
  for (const file of ["package.json", path.join(".claude-plugin", "plugin.json")]) patch(file, `"version": "${PIN}"`, `"version": "${OLD_VERSION}"`);
  patch(path.join("scripts", "lib", "config.js"), `const FORMAT = ${FORMAT};`, `const FORMAT = ${OLD};`);
  fs.writeFileSync(p.file(path.join("pkg", `v${OLD_VERSION}.json`)), JSON.stringify({ version: OLD_VERSION, commit: "0".repeat(40), sha256: hashDir(copy) }));
  return copy;
}

test("journey list-update: after a new story and two more updates the older version brings the old list back, names the copy with the new story, and a second update converts again", T, (t) => {
  const p = oldProject(t);
  const older = olderCopy(p);
  const src = sourceRepo(t);
  const [before, oldPlan] = p.saved();

  updated(p, src);
  assert.equal(p.list().version, 5);
  const filed = run(ROOT, p, ["story", "idea", "Filed after the update", "--why", "It came later.", "--track", "shop"]);
  assert.equal(filed.status, 0, filed.stderr);
  updated(p, src);
  updated(p, src);

  const newer = p.saved(), refused = run(older, p, ["update"]); // the file's number is behind: the clone's marker still stops it (#1253)
  assert.equal(refused.status, 1, refused.stdout + refused.stderr);
  assert.match(refused.stderr, /never moves the pin back/); assert.deepEqual(p.saved(), newer, "nothing moved");
  assert.equal(run(ROOT, p, ["update", "--rollback"]).status, 0); const back = run(older, p, ["update"]);
  assert.equal(back.status, 0, back.stdout + back.stderr);
  assert.deepEqual(p.saved(), [before, oldPlan], "the old list, batch and tracks are back");
  const backups = fs.readdirSync(p.file("backups"));
  const kept = backups.find((name) => raw(path.join(p.file("backups"), name, "state", "stories.json"))?.includes("Filed after the update"));
  assert.ok(kept, `a saved copy holds the new story: ${backups}`);
  assert.ok((back.stdout + back.stderr).includes(kept), `the output names it (${kept}):\n${back.stdout}`);

  updated(p, src);
  assert.equal(p.list().version, 5);
  assert.equal(p.list().line?.goal, "Safe carts");
});

test("journey list-update: the new version on an older format.json reads the list and refuses every write, the file unchanged", T, (t) => {
  const p = oldProject(t);
  const before = p.saved();
  const listed = run(ROOT, p, ["story", "list"]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /Checkout form/);
  for (const args of [["set", "5", "--title", "Other"], ["move", "5", "first"], ["line", "after", "5"], ["idea", "A wish", "--why", "Why.", "--track", "shop"]]) {
    const refused = run(ROOT, p, ["story", ...args]);
    assert.equal(refused.status, 1, `story ${args.join(" ")}: ${refused.stdout}`);
    assert.match(refused.stderr, /run \/trickster:update/, args.join(" "));
    assert.deepEqual(p.saved(), before, `story ${args.join(" ")} wrote`);
  }
});

test("story restore: a copy of format 3 and, on a damaged list, a copy of format 4 come back with every story in a place of its own", T, (t) => {
  const p = oldProject(t);
  const src = sourceRepo(t);
  const Copies = require("../../scripts/story/copies");
  const copyNow = () => Copies.takeCopy(p.state, p.file("stories.json"), "another text", { factsFile: p.file("facts.jsonl") });
  const old = copyNow(); // the list of format 3, as an older version copied it
  updated(p, src);
  const story = (...args) => {
    const done = run(ROOT, p, ["story", ...args]);
    assert.equal(done.status, 0, `story ${args.join(" ")}: ${done.stdout}${done.stderr}`);
    return done.stdout;
  };
  const numbered = () => {
    const orders = p.list().items.filter((item) => !item.inbox).map((item) => item.order);
    assert.ok(orders.every(Number.isInteger) && new Set(orders).size === orders.length, String(orders));
  };

  story("restore", old);
  assert.equal(p.list().version, 5, "converted as it is restored");
  assert.equal(p.item(10).track, "shop", "the tracks of today stay");
  assert.equal(p.list().line?.goal, "Safe carts");
  numbered();
  assert.match(story("list"), /Checkout form/);

  const now = copyNow();
  story("idea", "Filed after the copy", "--why", "It came later.", "--track", "shop");
  fs.writeFileSync(p.file("stories.json"), "{ torn");
  story("restore", now);
  assert.equal(p.item(19)?.title, "Filed after the copy");
  numbered();
});
