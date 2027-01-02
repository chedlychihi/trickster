// #1492 parts C and D (docs/specs/planning-gets-simpler.md, journey update-28 and the Rules line): the update to config
// format 28 loses nothing typed and puts the backup back when a write fails; each gone command names its replacement.
// The project and its state are made up and lie in a temp folder.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, ROOT, DEV_CHANNEL } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { storyProject } = require("../helpers/story-mgmt");
const { at, story } = require("../helpers/old-list");
const { trustDir } = require("../../scripts/lib/main-checkout");

const T = { timeout: 120000 };
const OLD = 27, OLD_VERSION = "0.1.3";
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const raw = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);

const track = (id, name, todo, retiredAt = null) => ({ id, name, direction: `Where ${name} goes`, retiredAt, todo });

/** A project at format 27 with one of everything that goes */
function oldProject(t) {
  const config = minimalConfig({ version: OLD, trickster: undefined, ...DEV_CHANNEL, branches: { base: "main" }, work: { profiles: { normal: { pointsDays: 30 } } } });
  const p = project(t, { config });
  p.config = path.join(p.main, "trickster.config.json");
  p.state = path.join(p.main, ".trickster");
  p.file = (name) => path.join(p.state, name);
  fs.mkdirSync(p.file("pkg"), { recursive: true });
  const items = [
    story(1, "Cart page", { track: "shop", nextUp: "then the totals é" }),
    story(2, "Dropped bills", { track: "shop", resolution: { kind: "dropped", reason: "no", by: "you", at: at(5) }, doneAt: at(5) }),
    story(3, "Built thing", { track: "shop", done: 4 }),
    story(4, "Blocker", { release: "p1" }),
    story(5, "Dated", { milestone: "v-one é" }),
  ];
  const tracks = [
    track("shop", "Shop", [{ n: 1, text: "Export the orders é" }, { n: 2, text: "Print the bills é", story: 2 }, { n: 3, text: "Built line é", story: 3 }]),
    track("old", "Old", [{ n: 1, text: "Old wish é" }], at(6)),
  ];
  const foreign = [{ ref: "b-9", title: "Other clone work é", pr: 5, branch: "feature/b-9", mergedAt: at(4) }];
  fs.writeFileSync(p.file("stories.json"), `${JSON.stringify({ version: 5, next: 6, items, foreign, inboxRepaired: true, tracks, needs: [] }, null, 2)}\n`);
  fs.writeFileSync(p.file("decisions.json"), '[{"id":1,"what":"Keep the cookie","paths":[]}]\n');
  fs.writeFileSync(p.file("rounds.json"), "[]\n");
  fs.writeFileSync(p.file("format.json"), JSON.stringify({ format: OLD, version: OLD_VERSION }));
  fs.writeFileSync(p.file(path.join("pkg", "current.json")), JSON.stringify({ version: OLD_VERSION, at: at(1) }));
  p.settings = path.join(trustDir(p.main), "settings.json");
  fs.mkdirSync(path.dirname(p.settings), { recursive: true });
  const own = (value) => ({ value, at: new Date().toISOString(), by: "owner" });
  fs.writeFileSync(p.settings, JSON.stringify({ "work.profiles.normal.pointsDays": own(20), "work.profiles.normal.waitDays": own(14) }));
  p.list = () => read(p.file("stories.json"));
  return p;
}

const update = (p, src, env = {}) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src.dir], {
  cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 100000, env: { ...process.env, ...env },
});
const updated = (p, src) => { const done = update(p, src); assert.equal(done.status, 0, done.stdout + done.stderr); return done.stdout; };
/** the printed lines that match `kind` */
const linesOf = (text, kind) => text.split("\n").filter((line) => kind.test(line)).join("\n");

test("#1492 C update-28: pointsDays goes from the project and the clone, the format is the current one, and a second run changes nothing", T, (t) => {
  const p = oldProject(t);
  const src = sourceRepo(t);
  const out = updated(p, src);
  const config = read(p.config);
  assert.equal(config.version, require("../../scripts/lib/config").FORMAT);
  assert.equal(config.work?.profiles?.normal?.pointsDays, undefined, "the project's setting");
  assert.deepEqual(Object.keys(read(p.settings)), ["work.profiles.normal.waitDays"], "only the clone's pointsDays went");
  assert.match(out, /pointsDays/);
  for (const verb of ["status", "orchestrate"]) {
    const ran = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", verb], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(ran.status, 0, `story ${verb} after the update: ${ran.stderr}`);
  }
  const files = [p.config, p.settings, p.file("stories.json")];
  const before = files.map(raw);
  updated(p, src);
  assert.deepEqual(files.map(raw), before);
});

test("#1492 D update-28: open still-to-do lines become ideas, next up, release and milestone notes, copies go; counts and kept paths are printed", T, (t) => {
  const p = oldProject(t);
  const src = sourceRepo(t);
  const kept = ["decisions.json", "rounds.json"].map((name) => raw(p.file(name)));
  const out = updated(p, src);
  const list = p.list();
  const item = (id) => list.items.find((one) => one.id === id);
  const ideas = list.items.filter((one) => one.inbox).map((one) => [one.title, one.track ?? null]).sort();
  assert.deepEqual(ideas, [["Export the orders é", "shop"], ["Old wish é", null], ["Print the bills é", "shop"]], "the built line makes no idea");
  assert.deepEqual(list.tracks.flatMap((one) => one.todo || []), []);
  for (const [id, key, value] of [[1, "nextUp", "then the totals é"], [4, "release", "p1"], [5, "milestone", "v-one é"]]) {
    assert.equal(item(id)[key] ?? null, null, `${key} goes`);
    assert.ok(JSON.stringify(item(id).log).includes(value), `#${id} keeps ${key} as a note`);
  }
  assert.deepEqual(list.foreign || [], []);
  assert.deepEqual(["decisions.json", "rounds.json"].map((name) => raw(p.file(name))), kept);
  for (const name of ["decisions.json", "rounds.json"]) assert.ok(out.includes(name), `${name} is named: ${out}`);
  for (const [kind, count] of [[/still to do/i, 3], [/next.?up/i, 1], [/release/i, 1], [/milestone/i, 1], [/cop(y|ie)/i, 1]]) {
    assert.match(linesOf(out, kind), new RegExp(`\\b${count}\\b`), `a line for ${kind} with its count: ${out}`);
  }
  const before = [p.file("stories.json"), p.config].map(raw);
  updated(p, src);
  assert.deepEqual([p.file("stories.json"), p.config].map(raw), before, "a second run changes nothing");
});

test("#1492 D update-28: a finished wait keeps its time when a still-to-do line becomes an idea", T, (t) => {
  const p = oldProject(t);
  const src = sourceRepo(t);
  const list = p.list();
  list.items.push(story(6, "Waits é", { after: [{ id: 3, name: "Built thing", doneAt: at(4) }] }));
  fs.writeFileSync(p.file("stories.json"), JSON.stringify({ ...list, next: 7 }));
  const waits = () => p.list().items.filter((one) => !one.inbox).map((one) => [one.id, one.after || []]);
  const before = waits();
  updated(p, src);
  assert.deepEqual(waits(), before);
  const once = raw(p.file("stories.json"));
  updated(p, src);
  assert.equal(raw(p.file("stories.json")), once, "a second run changes nothing");
});

/** A preload for the update's process: its first write of <state>/stories.json fails */
function failedWrite(p) {
  const file = path.join(p.dir, "fault.js");
  fs.writeFileSync(file, `const fs = require("node:fs"), path = require("node:path");
let failed = false;
for (const name of ["renameSync", "writeFileSync"]) {
  const real = fs[name];
  fs[name] = (...args) => {
    const to = String(name === "renameSync" ? args[1] : args[0]);
    if (!failed && path.basename(to) === "stories.json" && path.basename(path.dirname(to)) === ".trickster") { failed = true; throw new Error("the disk is full"); }
    return real(...args);
  };
}
`);
  return { NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${file.replace(/\\/g, "/")}"`.trim() };
}

test("#1492 D update-28: a failed write of the list puts the backup back", T, (t) => {
  const p = oldProject(t);
  const files = [p.config, p.settings, p.file("stories.json")];
  const before = files.map(raw);
  const done = update(p, sourceRepo(t), failedWrite(p));
  assert.notEqual(done.status, 0, `the list was never written, or the failure passed: ${done.stdout}`);
  assert.match(done.stdout + done.stderr, /the disk is full/);
  assert.deepEqual(files.map(raw), before);
});

/** Runs each command; each is refused (exit 1) and its words match */
function gone(p, cases) {
  const wrong = cases.flatMap(([args, words]) => {
    const done = p.run(...args);
    return done.status === 1 && words.test(done.stderr) ? [] : [`story ${args.join(" ")} → ${done.status} ${done.stderr.trim()}`];
  });
  assert.deepEqual(wrong, []);
}

test("#1492 C update-28: pointsDays only in the clone's own settings goes too", T, (t) => {
  const p = oldProject(t);
  const config = read(p.config);
  delete config.work;
  fs.writeFileSync(p.config, JSON.stringify(config));
  updated(p, sourceRepo(t));
  assert.deepEqual(Object.keys(read(p.settings)), ["work.profiles.normal.waitDays"]);
});

test("#1492 C rules: story points and its reader's brief are gone", T, (t) => {
  const p = storyProject(t);
  p.ok("add", "First é", "--kind", "docs");
  gone(p, [[["points"], /gone/], [["points", "1"], /gone/], [["points", "1", "--apply", "--unread"], /gone/]]);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, "agents", "explore-cheap.md"), "utf8"), /points/i);
});

test("#1492 D rules: each gone command of the list is refused and names its replacement, or says gone", T, (t) => {
  const p = storyProject(t);
  p.ok("add", "First é", "--kind", "docs", "--done-when", "it works é");
  p.ok("track", "add", "Shop", "--direction", "go é");
  p.ok("step", "add", "1", "task", "a later wish é", "--serves", "1");
  const note = /story log .*--kind decision/, idea = /story idea/, off = /gone/;
  gone(p, [
    [["decision", "add", "Keep it"], note], [["decisions"], /story log .*--kind decision|gone/], [["round", "previous", "login"], off],
    [["track", "todo", "shop", "Later é"], idea], [["add", "--from-track", "shop.1"], idea], [["step", "move", "1.1", "--to", "track"], /story idea[\s\S]*step drop/],
    [["set", "1", "--next-up", "soon"], off], [["set", "1", "--release", "none"], /ship-blocker|gone/], [["release-import", "gaps.json"], off],
  ]);
});

test("#1492 D rules: an eleventh open line is refused with story idea and step drop, not the track", T, (t) => {
  const p = storyProject(t);
  p.ok("add", "First é", "--kind", "docs", "--done-when", "it works é");
  for (let n = 1; n <= 10; n += 1) p.ok("step", "add", "1", "task", `line ${n} é`, "--serves", "1");
  const over = p.run("step", "add", "1", "task", "line 11 é", "--serves", "1");
  assert.equal(over.status, 1, over.stdout);
  assert.match(over.stderr, /story idea[\s\S]*step drop/);
  assert.doesNotMatch(over.stderr, /--to track/);
});
