// #677 part 2a (docs/specs/gates-read-profile-parts.md, A1, A2, A4, A5 without A5.3, A8, A9; rows "Part 2a"): the import
// map is scanned and printed, nothing is narrowed. Edge rules run through `closure` on small temp repositories; the
// selection runs through `check --light` and its printed block.
// Interface chosen by these tests: `closure(root, tests)` returns `{ <test>: { files: [path], opaque: [path] } }`, paths
// from the root with `/`. `affected(root, lanes, files, { now })` returns or prints A8's line; its shape is not held.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");
const { put } = require("../helpers/lanes");
const { gating } = require("../helpers/merge-gate");

const MODULE = path.join(ROOT, "scripts", "lanes", "import-map.js");
const map = () => {
  assert.ok(fs.existsSync(MODULE), "scripts/lanes/import-map.js is not built");
  return require(MODULE);
};

/** a git repository `repo` in a temp folder: `files` are tracked, `loose` are not; `outside.js` sits beside it */
function repo(t, files, loose = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster map é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const root = path.join(dir, "repo");
  put(dir, "outside.js", "");
  for (const [file, text] of Object.entries(files)) put(root, file, text);
  gitIn(root, "init", "-q");
  gitIn(root, "add", "-A");
  for (const [file, text] of Object.entries(loose)) put(root, file, text);
  return root;
}
/** what test/t.test.js with this text reaches, itself left out */
function reached(t, text, others, loose) {
  const root = repo(t, { "test/t.test.js": text, ...Object.fromEntries(others.map((file) => [file, ""])) }, loose);
  const one = map().closure(root, ["test/t.test.js"])["test/t.test.js"];
  return { files: one.files.filter((file) => file !== "test/t.test.js").sort(), opaque: one.opaque };
}

test("every literal relative require and import form gives its edge; a package or node: name gives none", { timeout: 60000 }, (t) => {
  const text = `require("../src/a"); require.resolve("../src/b"); import c from "../src/c.mjs";
export * from "../src/d.cjs"; import("../src/e"); require("../src/f"); require("../src/dir");
require("node:fs"); require("left-pad");`;
  const edges = ["src/a.js", "src/b.js", "src/c.mjs", "src/d.cjs", "src/dir/index.js", "src/e.js", "src/f.json"];
  assert.deepEqual(reached(t, text, [...edges, "left-pad.js"]).files, edges);
});

test("path literals give an edge only to a tracked file", { timeout: 60000 }, (t) => {
  const text = 'run(path.join(ROOT, "scripts", "lib", "x.js")); run("bin/cli.js"); run("bin/loose.js");';
  assert.deepEqual(reached(t, text, ["scripts/lib/x.js", "bin/cli.js"], { "bin/loose.js": "" }).files, ["bin/cli.js", "scripts/lib/x.js"]);
});

test("a folder run before a non-literal argument reaches every tracked JS file below it", { timeout: 60000 }, (t) => {
  const others = ["scripts/a.js", "scripts/deep/b.js", "scripts/note.md", "other/c.js"];
  assert.deepEqual(reached(t, 'path.join(ROOT, "scripts", ...parts);', others).files, ["scripts/a.js", "scripts/deep/b.js"]);
});

test("a template literal with ${ is a non-literal argument; one without is a literal", { timeout: 60000 }, (t) => {
  const others = ["scripts/hooks/a.js", "scripts/hooks/b.js", "scripts/lib/x.js", "scripts/lib/y.js"];
  const text = 'path.join(ROOT, "scripts", "hooks", `${name}.js`); path.join(ROOT, "scripts", "lib", `x.js`);';
  assert.deepEqual(reached(t, text, others).files, ["scripts/hooks/a.js", "scripts/hooks/b.js", "scripts/lib/x.js"]);
});

test("an array of tracked top-level folder names gives a folder edge to each; other arrays give none", { timeout: 60000 }, (t) => {
  const others = ["bin/a.js", "scripts/b.js", "hooks/c.js", "extra/d.js"];
  const text = 'const PARTS = ["bin", "scripts", "hooks"]; const NONE = ["linux", "windows"];';
  assert.deepEqual(reached(t, text, others).files, ["bin/a.js", "hooks/c.js", "scripts/b.js"]);
});

test("require(name) and import(name) mark the file opaque", { timeout: 60000 }, (t) => {
  const root = repo(t, { "test/r.test.js": "require(name);", "test/i.test.js": "import(name);", "test/n.test.js": 'require("node:fs");' });
  const got = map().closure(root, ["test/r.test.js", "test/i.test.js", "test/n.test.js"]);
  assert.deepEqual(Object.fromEntries(Object.entries(got).map(([file, one]) => [file, one.opaque])),
    { "test/r.test.js": ["test/r.test.js"], "test/i.test.js": ["test/i.test.js"], "test/n.test.js": [] });
});

test("a path built from variables only gives no edge (known limit)", { timeout: 60000 }, (t) => {
  assert.deepEqual(reached(t, "path.join(ROOT, part);", ["scripts/a.js"]).files, []);
});

test("closure ends on a cycle, skips a missing file and ignores a path outside the repository", { timeout: 60000 }, (t) => {
  const root = repo(t, { "test/t.test.js": 'require("../a"); require("../gone"); require("../../outside");',
    "a.js": 'require("./b");', "b.js": 'require("./a");' });
  const { files } = map().closure(root, ["test/t.test.js"])["test/t.test.js"];
  assert.deepEqual(files.filter((file) => file !== "test/t.test.js").sort(), ["a.js", "b.js"]);
});

test("for every test file of this repository the map holds every edge fileHash's old require scan found", { timeout: 120000 }, () => {
  const OLD = /require\(\s*(['"])(\.{1,2}\/[^'"]+)\1\s*\)/g; // cache.js before this part
  const tracked = new Set(gitIn(ROOT, "ls-files", "-z").split("\0").filter(Boolean));
  const tests = [...tracked].filter((file) => /^test\/.+\.test\.js$/.test(file));
  const old = (file, seen = new Set()) => {
    if (seen.has(file)) return seen;
    seen.add(file);
    for (const [, , spec] of fs.readFileSync(path.join(ROOT, file), "utf8").matchAll(OLD)) {
      const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
      const next = [base, `${base}.js`, `${base}.json`, `${base}/index.js`].find((one) => tracked.has(one));
      if (next) old(next, seen);
    }
    return seen;
  };
  const got = map().closure(ROOT, tests);
  const missed = tests.flatMap((file) => {
    const has = new Set([file, ...got[file].files]);
    return [...old(file)].filter((one) => !has.has(one)).map((one) => `${file} -> ${one}`);
  });
  assert.deepEqual(missed, []);
});

test("past 20 seconds between two files, or on an error, the line says the lanes run in full", { timeout: 60000 }, (t) => {
  const lanes = [{ name: "lib", command: "node --test --test-timeout=1000 test/a.test.js test/b.test.js", files: ["src/**", "test/**"] }];
  const root = repo(t, { "test/a.test.js": 'require("../src/x");', "test/b.test.js": "", "src/x.js": "" });
  const { affected } = map();
  const said = (where, options) => {
    const lines = [], log = console.log;
    console.log = (...parts) => lines.push(parts.join(" "));
    try { lines.push(JSON.stringify(affected(where, lanes, ["src/x.js"], options)) || ""); } finally { console.log = log; }
    return lines.join("\n");
  };
  const LINE = /import map not built \(.+?\): running the selected lanes in full/;
  let calls = 0;
  assert.doesNotMatch(said(root), LINE);
  assert.match(said(root, { now: () => (calls++ ? 21000 : 0) }), LINE);
  assert.match(said(path.join(root, "no such folder")), LINE);
});

// The journey: lanes lib (5 tests), web (2), tool (not a --test list) and the fallback rest (1).
const HEAD = `"${process.execPath}" --test --test-timeout=60000`;
const body = (...requires) => `${requires.map((one) => `require("../../${one}");`).join("\n")}\nrequire("node:test")("t", () => {});\n`;
const listed = (folder, names) => `${HEAD} ${names.map((name) => `test/${folder}/${name}.test.js`).join(" ")}`;

/** a pushed base with the lanes' sources and tests; `change(files)` commits them on the branch and runs check --light */
function journey(t, { libTests = ["a", "b", "c", "d", "e"], imports = {} } = {}) {
  const lane = (name, command, folders) => ({ name, command, files: folders.map((folder) => `${folder}/**`) });
  const lanes = [lane("lib", listed("lib", libTests), ["src/lib", "test/lib", "test/helpers"]),
    lane("web", listed("web", ["f", "g"]), ["src/web", "test/web", "test/helpers"]),
    lane("tool", `"${process.execPath}" "A.js"`, ["tool"]),
    lane("rest", listed("rest", ["r"]), ["test/rest"])];
  const p = gating(t, { lanes, fallbackLane: "rest", prGate: { profiles: { strict: { local: "affected" } } } });
  const uses = { a: ["src/lib/one", "src/lib/wide", "test/helpers/h"], b: ["src/lib/mid", "src/lib/wide"], c: ["src/lib/wide"], ...imports };
  const files = { "src/lib/one.js": "", "src/lib/wide.js": "", "src/lib/lonely.js": "", "src/lib/deep.js": "",
    "src/lib/mid.js": 'require("./deep");', "src/lib/dyn.js": "module.exports = (name) => require(name);",
    "src/lib/data.json": "{}", "src/web/page.js": "", "src/web/notes.md": "one", "tool/t.js": "", "test/helpers/h.js": "",
    "test/lib/a.test.js": "", "test/web/f.test.js": body("src/web/page", "test/helpers/h"), "test/web/g.test.js": body(), "test/rest/r.test.js": body() };
  for (const name of libTests) files[`test/lib/${name}.test.js`] = body(...(uses[name] || []));
  for (const [file, text] of Object.entries(files)) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "map fixtures"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "main");
  p.change = (changed) => {
    for (const [file, text] of Object.entries(changed)) put(p.wt, file, text);
    gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change");
    const run = p.run("check", ["--light"]);
    const out = `${run.stdout}\n${run.stderr}`.replace(/\r/g, "");
    const block = out.match(/^affected: .*(?:\n {2}.*)*/m)?.[0];
    assert.equal(run.status, 0, out);
    assert.ok(block, `no affected block:\n${out}`);
    return { out, block };
  };
  return p;
}
const edit = (...files) => Object.fromEntries(files.map((file) => [file, "// changed\n"]));
const has = (block, line) => assert.match(block, line, block);

test("the block counts the selected lanes' files and names each planned file with its reason", { timeout: 240000 }, (t) => {
  const { block } = journey(t).change({ ...edit("src/lib/one.js", "src/lib/deep.js", "src/web/page.js") });
  has(block, /^affected: 3 changed files, 3 of 7 test files in 2 lanes \(plan only: the lanes run in full\)$/m);
  has(block, /^ {2}lib: 2 of 5 files$/m);
  has(block, /^ {4}test\/lib\/a\.test\.js +imports src\/lib\/one\.js$/m);
  has(block, /^ {4}test\/lib\/b\.test\.js +reaches src\/lib\/deep\.js through src\/lib\/mid\.js$/m);
  has(block, /^ {2}web: 1 of 2 files$/m);
  has(block, /^ {4}test\/web\/f\.test\.js +imports src\/web\/page\.js$/m);
});

test("a changed test file is planned alone in its lane", { timeout: 240000 }, (t) => {
  const { block } = journey(t).change({ "test/lib/e.test.js": `${body()}// changed\n` });
  has(block, /^ {2}lib: 1 of 5 files$/m);
  has(block, /^ {4}test\/lib\/e\.test\.js +changed$/m);
});

test("a source more than half of the lane's tests reach plans the lane in full", { timeout: 240000 }, (t) => {
  has(journey(t).change(edit("src/lib/wide.js")).block, /^ {2}lib: all 5 files +src\/lib\/wide\.js: wide \(3 of 5\)$/m);
});

test("a source no test imports plans the lane in full, though another changed file would narrow it", { timeout: 240000 }, (t) => {
  has(journey(t).change(edit("src/lib/lonely.js", "src/lib/one.js")).block, /^ {2}lib: all 5 files +src\/lib\/lonely\.js: no test imports it$/m);
});

test("a non-JS file, an unowned file and a shared helper select what they select today", { timeout: 240000 }, (t) => {
  const p = journey(t);
  const { block } = p.change({ "src/lib/data.json": "[]", "src/web/notes.md": "two", "other.txt": "x" });
  has(block, /^ {2}lib: all 5 files +src\/lib\/data\.json: not a JS file$/m);
  has(block, /^ {2}web: all 2 files +src\/web\/notes\.md: not a JS file$/m);
  has(block, /^ {2}rest: all 1 files? +other\.txt: no lane owns it$/m);
  const shared = p.change(edit("test/helpers/h.js")).block; // A5.3 is part 5: every matching lane in full
  has(shared, /^ {2}lib: all 5 files/m);
  has(shared, /^ {2}web: all 2 files/m);
});

test("a changed config plans the lane whose entry changed in full", { timeout: 240000 }, (t) => {
  const p = journey(t);
  const config = JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8"));
  config.lanes.find((lane) => lane.name === "web").timeoutMinutes = 14;
  const { block } = p.change({ "trickster.config.json": JSON.stringify(config, null, 2) });
  has(block, /^ {2}web: all 2 files +trickster\.config\.json: config$/m);
  assert.doesNotMatch(block, /^ {2}lib:/m);
});

test("a lane that is not a node --test list is planned in full", { timeout: 240000 }, (t) => {
  const { block } = journey(t).change(edit("tool/t.js"));
  has(block, /^ {2}tool: (?!\d+ of ).+$/m);
});

test("a test that reaches an opaque file is planned whenever its lane is selected", { timeout: 240000 }, (t) => {
  const { block } = journey(t, { imports: { d: ["src/lib/dyn"] } }).change(edit("src/lib/one.js"));
  has(block, /^ {2}lib: 2 of 5 files$/m);
  has(block, /^ {4}test\/lib\/d\.test\.js +dynamic require in src\/lib\/dyn\.js$/m);
});

test("past 20 files a lane's list ends with + <n> more", { timeout: 240000 }, (t) => {
  const libTests = Array.from({ length: 45 }, (_, i) => `n${String(i).padStart(2, "0")}`);
  const imports = Object.fromEntries(libTests.slice(0, 22).map((name) => [name, ["src/lib/one"]]));
  const { block } = journey(t, { libTests, imports }).change(edit("src/lib/one.js"));
  has(block, /^ {2}lib: 22 of 45 files$/m);
  assert.equal(block.match(/^ {4}test\/lib\//gm).length, 20, block);
  has(block, /^ {4}\+ 2 more$/m);
});

test("with the block printed, the lanes run their full commands (plan only)", { timeout: 240000 }, (t) => {
  const { out } = journey(t).change(edit("src/lib/one.js"));
  assert.deepEqual(out.match(/^\w+: running .*$/gm), [`lib: running ${listed("lib", ["a", "b", "c", "d", "e"])}`]);
});
