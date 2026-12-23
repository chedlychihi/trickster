// `story picture --label` / `--replace` (docs/specs/screen-targets-values.md, Test plan "Story CLI"; part 1a; security
// T9, T10, T12 and the part 1a attack list G1-G3, G5): a label, its character rule, the replace delete scope.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { project } = require("../helpers/project");

const CLI = path.join(__dirname, "..", "..", "bin", "trickster.js");
const L = "Board 1440: final";
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(12)]);
function labelled(t) {
  const p = project(t); p.state = path.join(p.main, ".trickster");
  p.items = () => JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).items;
  p.story = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
  p.png = (name = "shot é.png") => { const file = path.join(p.dir, name); fs.writeFileSync(file, PNG); return file; };
  p.pictures = (id = 0) => (p.items()[id]?.pictures || []);
  assert.equal(p.story("add", "Board").status, 0);
  return p;
}
const storeFiles = (p) => { const dir = path.join(p.state, "pictures"); return fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []; };

test("story picture --label stores the label and story show prints it", (t) => {
  const p = labelled(t);
  const done = p.story("picture", "1", p.png(), "--label", L);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.pictures().length, 1);
  assert.equal(p.pictures()[0].label, L);
  assert.ok(p.story("show", "1").stdout.includes(`${L}: ${p.pictures()[0].path}`));
});

test("story picture --label with two files → `one file per --label`, nothing stored; --replace without --label → refused", (t) => {
  const p = labelled(t);
  const two = p.story("picture", "1", p.png("a.png"), p.png("b.png"), "--label", L);
  assert.equal(two.status, 1); assert.match(two.stderr, /one file per --label/);
  const bare = p.story("picture", "1", p.png(), "--replace");
  assert.equal(bare.status, 1); assert.match(bare.stderr, /--replace/); assert.doesNotMatch(bare.stderr, /No file/);
  assert.deepEqual([p.pictures().length, storeFiles(p).length], [0, 0]);
});

test("story picture --replace unlists the older picture with that label and deletes its file; another label stays", (t) => {
  const p = labelled(t);
  for (const label of [L, "Rail 1440: final"]) assert.equal(p.story("picture", "1", p.png(), "--label", label).status, 0);
  const [old, other] = p.pictures().map((one) => one.path);
  const done = p.story("picture", "1", p.png(), "--label", L, "--replace");
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(p.pictures().map((one) => one.label).sort(), [L, "Rail 1440: final"]);
  assert.equal(fs.existsSync(old), false, "the replaced file is deleted");
  assert.ok(fs.existsSync(other), "the other label's file stays");
  assert.equal(storeFiles(p).length, 2);
});

test("G2 --replace touches only its own story: another story's picture with the same label stays listed and on disk", (t) => {
  const p = labelled(t);
  assert.equal(p.story("add", "Second").status, 0);
  assert.equal(p.story("picture", "2", p.png(), "--label", L).status, 0);
  assert.equal(p.story("picture", "1", p.png(), "--label", L).status, 0);
  const theirs = p.pictures(1)[0].path;
  const done = p.story("picture", "1", p.png(), "--label", L, "--replace");
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(p.pictures(1).map((one) => [one.path, one.label]), [[theirs, L]]);
  assert.ok(fs.existsSync(theirs), "story 2's file is on disk");
  assert.equal(p.pictures(0).length, 1);
});

test("G5 --replace with a refused or a missing source exits 1 and keeps the old picture listed and on disk", (t) => {
  const p = labelled(t);
  assert.equal(p.story("picture", "1", p.png(), "--label", L).status, 0);
  const [old] = p.pictures(); const files = storeFiles(p);
  const text = path.join(p.dir, "x.png"); fs.writeFileSync(text, "not a picture");
  for (const source of [text, path.join(p.dir, "missing.png")]) {
    const run = p.story("picture", "1", source, "--label", L, "--replace");
    assert.equal(run.status, 1, source);
    assert.deepEqual(p.pictures(), [old], "the old picture stays listed");
    assert.ok(fs.existsSync(old.path), "and on disk");
    assert.deepEqual(storeFiles(p), files);
  }
});

test("race: two --replace runs of one label at once leave exactly one picture with it and no orphan file", async (t) => {
  const p = labelled(t);
  assert.equal(p.story("picture", "1", p.png(), "--label", L).status, 0);
  // one source each: rewriting a shared one while the first run reads it made that run refuse an empty picture
  const run = (source) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, "story", "picture", "1", source, "--label", L, "--replace"], { cwd: p.wt, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    let stderr = "";
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("close", (code) => resolve({ code, stderr })); child.on("error", (error) => resolve({ code: -1, stderr: String(error) }));
  });
  const sources = [p.png("one é.png"), p.png("two é.png")];
  const runs = await Promise.all(sources.map(run));
  assert.deepEqual(runs.map((one) => one.code), [0, 0], runs.map((one) => one.stderr).join(""));
  assert.equal(p.pictures().filter((one) => one.label === L).length, 1);
  assert.equal(storeFiles(p).length, 1, storeFiles(p).join(", "));
});

test("story put leaves the pictures and their labels on the story that was put", (t) => {
  const p = labelled(t);
  assert.equal(p.story("add", "Second").status, 0);
  assert.equal(p.story("picture", "2", p.png(), "--label", "Rail 1440: final").status, 0);
  assert.equal(p.story("put", "2", "into", "1").status, 0);
  assert.deepEqual(p.pictures(1).map((one) => one.label), ["Rail 1440: final"]);
});

test("T10/G3 a label with a control, line, bidi or quote character, empty or over 120 characters is refused; 120 is stored", (t) => {
  const p = labelled(t);
  const ok = p.story("picture", "1", p.png(), "--label", "a".repeat(120));
  assert.equal(ok.status, 0, ok.stderr);
  const bad = ["x\x1b[31mred", "a\rb", "a\tb", "a b", 'say "x"', "", "a".repeat(121),
    "a\nb", "a\x7fb", "a\x9b31m", "a\x85b", "a b", "a‮b"];
  for (const label of bad) {
    const run = p.story("picture", "1", p.png(), "--label", label);
    assert.equal(run.status, 1, JSON.stringify(label));
    assert.match(run.stderr, /label/i, JSON.stringify(label)); assert.doesNotMatch(run.stderr, /No file/);
  }
  assert.equal(p.pictures().length, 1);
});

test("T9/G1 --replace deletes only inside the real <state>/pictures/: other paths, a sibling folder with the same prefix, the folder itself and a junction are only unlisted", (t) => {
  const p = labelled(t);
  const { state } = p;
  assert.equal(p.story("picture", "1", p.png(), "--label", L).status, 0);
  const keep = (file) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, "keep"); return file; };
  const kept = [keep(path.join(p.dir, "victim é.txt")), keep(path.join(state, "keep.txt")), keep(path.join(state, "pictures-old", "x.png")),
    keep(path.join(state, "picturesX.png")), keep(path.join(p.dir, "away", "far.png")), keep(path.join(state, "pictures", "bystander.png"))];
  fs.symlinkSync(path.join(p.dir, "away"), path.join(state, "pictures", "link"), "junction");
  const file = path.join(state, "stories.json"); const list = JSON.parse(fs.readFileSync(file, "utf8"));
  const stored = [kept[0], kept[1], kept[2], kept[3], path.join(state, "pictures", "link", "far.png"), path.join(state, "pictures")];
  list.items[0].pictures.push(...stored.map((one) => ({ path: one, label: L })));
  fs.writeFileSync(file, JSON.stringify(list));
  const done = p.story("picture", "1", p.png(), "--label", L, "--replace");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.pictures().filter((one) => one.label === L).length, 1, "all the older ones are unlisted");
  for (const one of kept) assert.equal(fs.readFileSync(one, "utf8"), "keep", one);
  assert.ok(fs.statSync(path.join(state, "pictures")).isDirectory(), "the pictures folder itself stays");
});

test("T12 story picture copies and never deletes its source; a source that is a link is refused", (t) => {
  const p = labelled(t);
  const source = p.png();
  assert.equal(p.story("picture", "1", source, "--label", L).status, 0);
  assert.ok(fs.existsSync(source), "the source stays");
  const link = path.join(p.dir, "link.png");
  try { fs.symlinkSync(source, link); } catch (error) { if (error.code === "EPERM" || error.code === "EACCES") return; throw error; } // no symlink right on this PC: nothing to check
  const run = p.story("picture", "1", link, "--label", "Rail 1440: final");
  assert.equal(run.status, 1); assert.doesNotMatch(run.stderr, /No file/);
  assert.equal(p.pictures().length, 1);
});
