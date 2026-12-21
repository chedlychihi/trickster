// #314 code map (docs/specs/code-map.md, Test plan journey code-map, lines 3 to 6): `touches` with an open story, the cases the map cannot
// see or must say so about, the time limit (an injected clock, never a wait) and graphify going. The module interface and the text of an
// answer are at the top of code-map.test.js; the sample numbers in test/helpers/code-map-sample.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { makeSample, FILES, put } = require("../helpers/code-map-sample");
const { parallel } = require("../helpers/parallel-builds");
const { gitIn, ROOT, PIN } = require("../helpers/project");

const sample = makeSample();
test.after(() => sample.dispose());
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));

test("touches: users, the tests that reach the file and the open story on the same file, for the branch's own changes", { timeout: 120000 }, (t) => {
  const p = parallel(t);
  for (const [file, text] of Object.entries(FILES)) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "sample"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  p.story({ files: ["src/lib/shared.js"], branch: "feature/a-1-first", pr: { state: "OPEN" }, tree: false });
  p.story({ files: ["src/other.js"], branch: "feature/a-2-second", pr: { state: "OPEN" }, tree: false });
  p.commit("src/lib/shared.js", `${FILES["src/lib/shared.js"]}// changed on the branch\n`);
  for (const args of [["touches"], ["touches", "src/lib/shared.js"]]) {
    const run = p.run("map", args);
    assert.equal(run.status, 0, p.say(run));
    const out = run.stdout.split("\n");
    assert.ok(out.some((line) => line === "src/lib/shared.js"), `a block for the changed file (${args.join(" ")}):\n${run.stdout}`);
    assert.ok(out.some((line) => line.trim() === "imports src/a.js"), run.stdout);
    assert.ok(out.some((line) => /^\s*tests:.*test\/shared\.test\.js/.test(line)), run.stdout);
    const stories = out.find((line) => /^\s*stories:/.test(line)) || "";
    assert.match(stories, /#1\b/, run.stdout);
    assert.doesNotMatch(stories, /#2\b/, "a story on another file is not listed");
  }
});

test("a file that cannot be read is named as not read, the answer still comes", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  fs.rmSync(path.join(p.main, "src", "gone.js")); // git still lists it
  const run = p.run(["parts"]);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^not read: .*src\/gone\.js/m);
  assert.match(run.stdout, /^5 src\/lib\/shared\.js:2 esc: escape html text$/m);
});

test("a language without a row is named with its count, never read", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  assert.match(p.run(["uses", "esc"]).stdout, /^not read: .*3 \.rb files/m);
});

test("a computed require is named, so the reader knows the answer may miss a user", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  assert.match(p.run(["uses", "esc"]).stdout, /^computed names: .*src\/dyn\.js/m);
});

test("a question that finds nothing says what it searched; a name under 3 letters says it is not followed", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const none = p.run(["uses", "nosuchpart"]);
  assert.equal(none.status, 0, none.stderr);
  assert.match(none.stdout, /^nothing found for nosuchpart: searched [\d,]+ files/m);
  assert.match(p.run(["uses", "ab"]).stdout, /names under 3 letters/);
});

test("lock files, minified files and files over 1 MB are left out", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  p.put("src/app.min.js", "function minPart() {}\nmodule.exports = { minPart };\n");
  p.put("src/huge.js", `function hugePart() {}\nmodule.exports = { hugePart };\n${"// x\n".repeat(220000)}`);
  p.put("pnpm-lock.yaml", "esc: 1\n");
  assert.ok(fs.statSync(path.join(p.main, "src", "huge.js")).size > 1024 * 1024);
  const run = p.run(["parts", "src"]);
  assert.equal(run.status, 0, run.stderr);
  const lines = p.lines(run);
  assert.ok(lines.includes("5 src/lib/shared.js:2 esc: escape html text"), "the real parts are listed");
  assert.ok(!lines.some((line) => /minPart|hugePart/.test(line)), lines.join("\n"));
});

test("time: past 10 seconds the answer is partial, says how much it read, and still answers", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  let spent = 0;
  const done = lib("map", "answers.js").ask(p.main, ["parts"], { now: () => (spent += 1000) });
  const first = done.lines[0];
  const found = /^partial: ([\d,]+) of ([\d,]+) files read$/.exec(first);
  assert.ok(found, `first line: ${first}`);
  assert.ok(Number(found[1].replace(/,/g, "")) < Number(found[2].replace(/,/g, "")), first);
  assert.ok(done.lines.length > 1, "an answer with what was read follows");
});

test("time: a quick read has no partial line", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  assert.ok(!lib("map", "answers.js").ask(p.main, ["parts"], { now: () => 0 }).lines.some((line) => line.startsWith("partial")));
});

test("graph: the config step removes graph.afterMerge, keeps the graphify folder and a project's own graphify tool", { timeout: 120000 }, (t) => {
  const { MIGRATIONS } = lib("lib", "migrations.js");
  const { FORMAT, parseConfig, withDefaults } = lib("lib", "config.js");
  const step = MIGRATIONS.find((one) => one.to === 17);
  assert.ok(step && typeof step.config === "function" && FORMAT >= 17, "a `to: 17` step and FORMAT 17");
  const raw = { version: 16, graph: { afterMerge: true }, tools: { suggested: [{ name: "graphify", install: "uv tool install graphifyy" }, { name: "rtk" }] } };
  const next = step.config(structuredClone(raw));
  assert.ok(!Object.hasOwn(next, "graph"), "the key is gone");
  assert.deepEqual(next.tools, raw.tools, "the project's own tools.suggested keeps graphify, install line included");
  assert.match(String(typeof step.notice === "function" ? step.notice(raw) : step.notice), /graph/);
  assert.ok(!(typeof step.notice === "function" ? step.notice({ version: 16 }) : null), "no notice when the key was never there");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trickster é graph "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* never throws */ } });
  put(dir, "graphify-out/graph.json", "{\"mine\":true}");
  const old = { version: 5, trickster: PIN, graph: { afterMerge: true }, tools: { suggested: [{ name: "graphify" }] } };
  const read = parseConfig(JSON.stringify(old));
  assert.ok(!Object.hasOwn(read, "graph"), "an old config is read, and updated, without the key");
  assert.deepEqual(read.tools.suggested, [{ name: "graphify" }]);
  assert.equal(fs.readFileSync(path.join(dir, "graphify-out", "graph.json"), "utf8"), "{\"mine\":true}", "the user's own folder is not touched");
  assert.ok(!Object.hasOwn(withDefaults({}), "graph"), "no default graph key either");
});

test("graph: the install step, the merge hook and the program entries are gone", { timeout: 120000 }, () => {
  assert.ok(!fs.existsSync(path.join(ROOT, "scripts", "install", "graph.js")));
  assert.ok(!/graphAfterMerge|install\/graph/.test(fs.readFileSync(path.join(ROOT, "scripts", "ship", "merge.js"), "utf8")));
  assert.ok(!Object.hasOwn(JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8")), "graph"));
  assert.ok(!/graphify|\buv\b/.test(fs.readFileSync(path.join(ROOT, "scripts", "claude-tools.js"), "utf8").split("\n").filter((line) => /name:/.test(line)).join("\n")));
});
