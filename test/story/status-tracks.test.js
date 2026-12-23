// #698 part 1b (docs/specs/status-and-tracks.md values 13-17; rows 15-26 of status-and-tracks-tests.md) on the one list (#1191,
// docs/specs/story-list-line.md): tracks and Needs-you notes are on the list, a story names its track, and `track order | move
// | remove` became `story set <id> --track <track>|none`. A temp project (spaces, non-ASCII letters).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { simplify, story, main, ROOT, CLI } = require("../helpers/simplify");

const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const range = (n, from = 1) => Array.from({ length: n }, (_, i) => from + i);
const track = (id, stories = [], extra = {}) => ({ id, name: id, direction: `Why ${id}`, stories, retiredAt: null, ...extra });
const mergedStory = (id, days, extra = {}) => story(id, { doneAt: ago(days), resolution: { kind: "done", merged: true, pr: 900 + id, by: "merge", at: ago(days) }, ...extra });
const shipped = (id, extra = {}) => story(id, { link: { pr: 100 + id, branch: `feature/s${id}` }, ...extra });

function project(t, items = range(5).map((id) => story(id)), tracks) {
  const p = simplify(t);
  p.seed(items);
  p.view({ prs: Object.fromEntries(items.filter((one) => one.link).map((one) => [one.link.pr, { state: "OPEN", branch: one.link.branch }])) });
  p.planFile = path.join(p.state, "plan.json");
  /** the list with these tracks (each story of a track names it) and notes */
  p.write = ({ tracks: wanted = [], needs = [] }) => {
    const items = p.list().items.map(({ track: _, ...item }) => {
      const home = wanted.find((one) => one.stories.includes(item.id));
      return home ? { ...item, track: home.id } : item;
    });
    p.seed(items, { version: 4, needs, tracks: wanted.map(({ stories, ...one }) => one) });
  };
  p.write({ tracks: tracks || [] });
  p.plan = () => require("../../scripts/story/tracks").readPlan(p.state);
  p.active = () => p.plan().tracks.filter((one) => !one.retiredAt);
  p.ids = () => p.active().map((one) => [one.id, one.stories]);
  p.notes = (id) => p.list().items.find((one) => one.id === id).log.filter((one) => one.type === "note").length;
  p.status = (...args) => p.ok("status", "--no-file", ...args);
  /** exit 1, a message of the verb's own, the list byte for byte the same */
  p.denied = (args, pattern = /\S/) => {
    const before = fs.readFileSync(p.listFile, "utf8");
    const done = p.run(...args);
    const name = args.join(" ").slice(0, 80);
    assert.equal(done.status, 1, `${name}: ${done.stdout}${done.stderr}`);
    assert.doesNotMatch(done.stderr, /unknown command/, name);
    assert.match(done.stderr, pattern, name);
    assert.equal(fs.readFileSync(p.listFile, "utf8"), before, `${name} wrote`);
  };
  return p;
}
/** The `## <heading>` part up to the next heading */
const section = (text, heading) => {
  const found = text.replace(/\r/g, "").split(/^(?=## )/m).find((part) => part.startsWith(heading));
  assert.ok(found, `no ${heading} in:\n${text}`);
  return found;
};
const rows = (part) => part.split("\n").filter((line) => /\(#\d+\).*\|/.test(line));
const rowIds = (part) => rows(part).map((line) => /#\d+/.exec(line)[0]);

test("track add stores the track, notes each story once and moves them from In flight into the track's table; track list prints it", { timeout: 120000 }, (t) => {
  const p = project(t, [shipped(1), shipped(2), shipped(3)]);
  const added = p.ok("track", "add", "One Gate", "--direction", "One cheap truthful gate", "2", "1");
  assert.equal(added.trim().split("\n").length, 1);
  assert.deepEqual(p.ids(), [["one-gate", [1, 2]]], "in the one order");
  assert.deepEqual([p.notes(1), p.notes(2), p.notes(3)], [1, 1, 0]);
  const text = p.status();
  const part = section(text, "## Track 1: One Gate");
  assert.match(part, /^One cheap truthful gate$/m);
  assert.match(part, /^Story \| State$/m);
  assert.deepEqual(rowIds(part), ["#1", "#2"]); // in-flight stories stand first in id order (R2)
  assert.doesNotMatch(section(text, "## In flight"), /\(#[12]\)/);
  assert.doesNotMatch(text, /No tracks/);
  const listed = p.ok("track", "list");
  assert.match(listed, /^## Track 1: One Gate$/m);
  assert.doesNotMatch(listed, /## Needs you/);
  for (const line of listed.split(/\r?\n/).filter(Boolean)) assert.ok(text.includes(line), `track list line not in the view: ${line}`);
});

test("a refused track write exits 1 and leaves the list as it was", { timeout: 120000 }, (t) => {
  const items = [main(10), story(1), story(2, { parent: 10 }), mergedStory(3, 2), ...range(61, 100).map((id) => story(id))];
  const p = project(t, items);
  const base = [track("alpha", [1, 10]), track("beta"), track("old-r1", [], { name: "old", retiredAt: ago(1) })];
  p.write({ tracks: base });
  const add = (name, ...ids) => ["track", "add", name, "--direction", "d", ...ids];
  const refused = [
    [add("New", "99"), /99/], [add("New", "3")], [["set", "3", "--track", "beta"]], // unknown, closed
    [add("New", "1"), /#1\b/], [add("New", "2")], [["set", "2", "--track", "beta"], /#10/], // in a track; a part of a main story elsewhere
    [add("n".repeat(29) + "!".repeat(32))], [add("n".repeat(31))], [add("ALPHA")], [["track", "add", "New", "--direction", "d".repeat(121)]], // name, id, slug, direction
    [["track", "set", "nope", "--name", "x"]], [["set", "100", "--track", "old-r1"]], [["set", "100", "--track", "nope"]],
  ];
  for (const [args, pattern] of refused) p.denied(args, pattern);
  for (const [tracks, args] of [[range(9).map((n) => track(`t${n}`)), add("Tenth")], [[track("full", range(60, 100))], ["set", "160", "--track", "full"]]]) { p.write({ tracks }); p.denied(args); }
  p.write({ tracks: base });
  p.ok("track", "add", "n".repeat(29) + "!".repeat(31), "--direction", "d".repeat(120), "100"); // at the limits: accepted
});

test("a refused track write names a command that still exists", { timeout: 120000 }, (t) => {
  const p = project(t, [main(10), story(1), story(2, { parent: 10 })], [track("alpha", [1, 10]), track("beta")]);
  for (const args of [["track", "add", "New", "--direction", "d", "1"], ["set", "2", "--track", "beta"]]) {
    const done = p.run(...args);
    assert.equal(done.status, 1, args.join(" "));
    assert.doesNotMatch(done.stderr, /story track (order|move|remove|first)\b/, args.join(" "));
  }
});

test("set --track puts a story in a track, none takes it out; each placing leaves one note", { timeout: 120000 }, (t) => {
  const p = project(t, undefined, [track("alpha", [1, 2]), track("beta", [3])]);
  const moved = p.ok("set", "1", "--track", "beta");
  assert.equal(moved.trim().split("\n").length, 1);
  assert.match(moved, /Track 2 .*#1/);
  p.ok("set", "2", "--track", "2"); // a track by its printed number
  p.ok("set", "4", "--track", "beta");
  assert.deepEqual(p.ids(), [["alpha", []], ["beta", [1, 2, 3, 4]]]);
  p.ok("set", "3", "--track", "none");
  assert.deepEqual(p.ids(), [["alpha", []], ["beta", [1, 2, 4]]]);
  assert.deepEqual([p.notes(1), p.notes(2), p.notes(3), p.notes(4)], [1, 1, 1, 1]);
});

test("set and retire change the tracks only: no story's order or note; a rename keeps the id; a retired name is free again", { timeout: 120000 }, (t) => {
  const p = project(t, undefined, [track("alpha", [1, 2]), track("beta", [3])]);
  const stamp = () => p.list().items.map((item) => [item.id, item.order, item.log, item.updatedAt]);
  const before = stamp();
  p.ok("track", "set", "alpha", "--name", "Gamma", "--direction", "New way");
  assert.deepEqual([p.active()[0].id, p.active()[0].name, p.active()[0].direction], ["alpha", "Gamma", "New way"]);
  p.ok("track", "retire", "beta");
  const retired = p.plan().tracks.find((one) => one.retiredAt);
  assert.deepEqual([retired.id, retired.stories], ["beta-r1", []]);
  assert.deepEqual(stamp(), before);
  p.ok("track", "add", "beta", "--direction", "again");
  assert.deepEqual(p.active().map((one) => one.id), ["alpha", "beta"]);
});

test("the 21st retired track drops the oldest; unknown keys of a track are kept", { timeout: 120000 }, (t) => {
  const old = range(20).map((n) => track(`r${n}-r1`, [], { retiredAt: ago(30 - n) }));
  const p = project(t);
  p.write({ tracks: [...old, track("alpha", [], { colour: "red" })] });
  p.ok("track", "retire", "alpha");
  const gone = p.plan().tracks.filter((one) => one.retiredAt);
  assert.equal(gone.length, 20);
  assert.ok(!gone.some((one) => one.id === "r1-r1") && gone.some((one) => one.id === "alpha-r1"));
  assert.equal(gone.find((one) => one.id === "alpha-r1").colour, "red");
});

test("two moves of one story at the same moment leave it in exactly one active track", { timeout: 120000 }, async (t) => {
  const p = project(t, undefined, [track("alpha", [1]), track("beta"), track("gamma")]);
  const children = [];
  t.after(() => children.forEach((child) => child.kill()));
  const done = await Promise.all(["beta", "gamma"].map((to) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, "story", "set", "1", "--track", to], { cwd: p.wt, windowsHide: true, env: { ...process.env, ...p.env } });
    children.push(child);
    let said = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => { said += data; });
    child.on("close", (status) => resolve({ status, said }));
  })));
  assert.deepEqual(done.map((one) => one.status), [0, 0], done.map((one) => one.said).join(""));
  const holding = p.active().filter((one) => one.stories.includes(1)).map((one) => one.id);
  assert.equal(holding.length, 1, `story 1 is in ${holding}`);
  assert.notEqual(holding[0], "alpha");
});

test("a write while the list's lock is held past the timeout is refused as locked", { timeout: 120000 }, (t) => {
  const p = project(t, undefined, [track("alpha", [1])]);
  const lock = `${p.listFile}.lock`;
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  p.denied(["track", "set", "alpha", "--name", "x"], /locked/);
});

test("the guard refuses a subagent's track and plan-note writes and passes its reads", { timeout: 120000 }, (t) => {
  const p = project(t);
  const { refusal } = require("../../scripts/hooks/fact-guard");
  const writes = ["track add x --direction d", "track set 1 --name x", "track order 1 2 3", "track move 3 1", "track remove 3", "track retire 1", 'status need add "x"', "status need done 1", 'status step add "x"'];
  for (const write of writes) assert.match(String(refusal(`trickster story ${write}`)), /Tracks and plan notes are the owner's: report it in your hand-off/, write);
  for (const read of ["status", "status --json", "track list"]) assert.equal(refusal(`trickster story ${read}`), null, read);
  const hook = (extra) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000,
    env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.wt }, input: JSON.stringify({ tool_name: "Bash", cwd: p.wt, tool_input: { command: "trickster story track move 3 1" }, ...extra }) });
  assert.equal(hook({ agent_id: "a1", agent_type: "trickster:builder" }).status, 2);
  assert.equal(hook({}).status, 0);
});

test("merged-into, removed and dropped stories leave a track at read", { timeout: 120000 }, (t) => {
  const p = project(t, undefined, [track("alpha", [1, 2, 3, 4])]);
  p.ok("put", "2", "into", "5");
  require("../../scripts/story/store").openStore(p.main).change((list) => require("../../scripts/story/stories").removeStory(list, "3"));
  p.patch(4, { doneAt: ago(0), resolution: { kind: "wont-do", by: "you", at: ago(0) } });
  const part = section(p.status(), "## Track 1: alpha");
  assert.deepEqual(rowIds(part), ["#1"]); // put does not move Y into X's place (#1192)
});

test("a plan.json beside an older list that does not parse is named in Not verified, left as it is, and refuses a write", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.seed(p.list().items);
  fs.writeFileSync(p.planFile, "{ broken");
  const text = p.status();
  assert.match(text, /^Not verified:.*plan\.json/m);
  assert.match(text, /No tracks/);
  p.denied(["track", "add", "x", "--direction", "d"], /plan\.json does not parse: fix or delete/);
  assert.equal(fs.readFileSync(p.planFile, "utf8"), "{ broken");
});

test("a main story in a track is one row counting its merged parts, with its first open part's state; a listed part keeps its row", { timeout: 120000 }, (t) => {
  const p = project(t, [main(10), mergedStory(1, 3, { parent: 10 }), shipped(2, { parent: 10 }), story(3, { parent: 10 })], [track("alpha", [10, 3])]);
  const found = rows(section(p.status(), "## Track 1: alpha"));
  assert.equal(found.length, 2);
  found.sort((a, b) => Number(!a.startsWith("Main")) - Number(!b.startsWith("Main")));
  assert.equal(found[0], "Main 10 ü (#10) parts 1/3 merged | shipped, Story 2 é (PR 102) open");
  assert.match(found[1], /^Story 3 é \(#3\) /);
});

test("a done story, merged today or earlier, is no row and folds into `Merged: <n>`, also on --since (R4)", { timeout: 120000 }, (t) => {
  const p = project(t, [mergedStory(1, 2), mergedStory(2, 0), story(3)], [track("alpha", [1, 2, 3])]);
  const part = section(p.status(), "## Track 1: alpha");
  assert.deepEqual(rowIds(part), ["#3"]);
  assert.match(part, /^Merged: 2$/m);
  const wide = section(p.status("--since", ago(3)), "## Track 1: alpha");
  assert.deepEqual(rowIds(wide), ["#3"]);
  assert.match(wide, /^Merged: 2$/m);
});

test("a track shows 8 rows, in-flight ones kept, and a Later line; a seventh track is one line; --json cuts nothing", { timeout: 120000 }, (t) => {
  const items = [...range(59).map((id) => story(id)), shipped(60), story(61), story(62)];
  const p = project(t, items, [track("alpha", range(60)), ...range(5, 2).map((n) => track(`t${n}`)), track("seventh", [61, 62])]);
  const text = p.status();
  const part = section(text, "## Track 1: alpha");
  assert.equal(rows(part).length, 8);
  assert.ok(rows(part).some((line) => line.startsWith("Story 60 é (#60)")), "the in-flight story is folded away");
  assert.match(part, /^Later: ([^,]+ \(#\d+\), ){3}[^,]+ \(#\d+\) \+48$/m);
  assert.match(text, /^Track 7: seventh, 2 open$/m);
  assert.doesNotMatch(text, /^## Track 7/m);
  const { tracks } = JSON.parse(p.ok("status", "--json"));
  assert.deepEqual([tracks.length, tracks[0].id, tracks[0].n, tracks[0].name, tracks[0].direction], [7, "alpha", 1, "alpha", "Why alpha"]);
  assert.equal(new Set([...tracks[0].rows, ...tracks[0].later].map((row) => row.id)).size, 60);
});

test("notes print last in Needs you, cleaned and naming their story; need done takes one away", { timeout: 120000 }, (t) => {
  const p = project(t, [story(1, { needs: "Answer the question" }), story(2)]);
  p.ok("status", "need", "add", `Pick a|b${String.fromCharCode(0x202e)} way`);
  p.ok("status", "need", "add", "Merge by hand", "--story", "2");
  const needs = () => section(p.status(), "## Needs you").split("\n").filter((line) => line.startsWith("- "));
  assert.match(needs().join("\n"), /^- .*Answer the question\n- .*Pick a\/b way\n- .*Story 2 é \(#2\).*Merge by hand$/);
  p.ok("status", "need", "done", String(p.list().needs[0].n));
  assert.equal(needs().length, 2);
  assert.doesNotMatch(needs().join("\n"), /Pick/);
});

test("a 13th note and a 161-character note are refused", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.write({ needs: range(11).map((n) => ({ n, text: `note ${n}`, story: null, by: "claude", at: ago(0) })) });
  p.denied(["status", "need", "add", "x".repeat(161)]);
  p.ok("status", "need", "add", "x".repeat(160));
  p.denied(["status", "need", "add", "one more"]);
});

test("a list write that fails leaves the track empty and no note", { timeout: 120000 }, (t) => {
  const p = project(t, undefined, [track("alpha")]);
  const preload = path.join(p.dir, "no list write.js");
  fs.writeFileSync(preload, `const fs = require("node:fs"); const real = fs.renameSync;\nfs.renameSync = (from, to) => { if (require("node:path").basename(String(to)) === "stories.json") throw new Error("list write failed here"); return real(from, to); };\n`);
  const before = fs.readFileSync(p.listFile, "utf8");
  const done = spawnSync(process.execPath, ["--require", preload, CLI, "story", "set", "1", "--track", "alpha"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, ...p.env } });
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /list write failed here/);
  assert.deepEqual(p.ids(), [["alpha", []]]);
  assert.equal(fs.readFileSync(p.listFile, "utf8"), before);
});
