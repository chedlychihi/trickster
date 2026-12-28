// #1400 (docs/specs/tests-that-read-it.md, Test plan "Journey lane-reads" and "Rules"): a test file that names a changed
// file runs before the merge, alone; what the scan cannot judge is printed. Real CLI in throwaway projects.
// The rules of what counts as a read: lane-reads-rules.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, templateSet } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { journey, edit } = require("../helpers/affected");
const { NAMES } = require("../helpers/ci-clock");
const { put, check } = require("../helpers/lanes");
const { keys, readSaved } = require("../../scripts/lanes/approval");
const { makePlan, reachLines } = require("../../scripts/lanes/plan");
const T = { timeout: 300000 };
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const HEAD = `"${process.execPath}" --test --test-timeout=60000`;
const GLOB = "test/lib/*.test.js";
const LANES = [{ name: "docs", command: `${HEAD} test/docs/d.test.js`, files: ["texts/**"] },
  { name: "lib", command: HEAD, files: ["test/lib/**"], testGlob: GLOB },
  { name: "rest", command: `${HEAD} test/rest/r.test.js`, files: ["other/**"] }];
// a .txt, not a skill: a changed steering text also asks the merge gate for a prompt reader
const SKILL = "texts/x/modes.txt";
const FROM_ROOT = 'const fs = require("node:fs"), path = require("node:path");\nconst ROOT = path.join(__dirname, "..", "..");\n';
/** a test file that logs its name and, with `read` (a path expression), fails when `phrase` is gone from that file */
const body = (log, read, phrase) => `${FROM_ROOT}require("node:test")("t", () => {
  fs.appendFileSync(${JSON.stringify(log)}, path.basename(__filename) + "\\n");
  ${read ? `if (!fs.readFileSync(${read}, "utf8").includes(${JSON.stringify(phrase)})) throw new Error("the phrase is gone");` : ""}
});\n`;
/** A pushed base: lane lib reads the skill (reads.test.js) and has a test that reads nothing; the branch has them merged */
function project(t, { more = () => ({}), lanes = LANES } = {}) {
  const p = gating(t, { template: tpls, lanes, fallbackLane: "rest" });
  put(p.trust, "approvals.json", JSON.stringify({ ...readSaved(p.trust), ...Object.fromEntries(keys(HEAD, [], GLOB).map((key) => [key, true])) }));
  const log = path.join(p.dir, "ran.log");
  const files = { [SKILL]: "the old sentence\n", "test/docs/d.test.js": body(log), "test/rest/r.test.js": body(log),
    "test/lib/reads.test.js": body(log, 'path.join(ROOT, "texts", "x", "modes.txt")', "old sentence"),
    "test/lib/other.test.js": body(log), ...more(log) };
  for (const [file, text] of Object.entries(files)) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "reader fixtures"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "main");
  p.change = (changed) => {
    for (const [file, text] of Object.entries(changed)) put(p.wt, file, text);
    gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change");
  };
  /** the test files run since the last call */
  p.took = () => {
    if (!fs.existsSync(log)) return [];
    const names = fs.readFileSync(log, "utf8").split("\n").filter(Boolean).sort();
    fs.rmSync(log, { force: true, maxRetries: 10, retryDelay: 200 });
    return names;
  };
  p.check = (...args) => { const run = check(p, args, { env: p.env }); return { status: run.status, stdout: run.stdout, out: `${run.stdout}\n${run.stderr}` }; };
  p.plan = () => {
    const run = p.check("--plan");
    assert.equal(run.status, 0, run.out);
    return { lanes: JSON.parse(run.stdout.split(/\r?\n/)[0].replace(/^lanes=/, "")), out: run.out };
  };
  p.entry = (sha) => {
    const saved = JSON.parse(fs.readFileSync(path.join(p.trust, "checks.json"), "utf8"));
    return { ...saved.greens, ...saved.laneGreens }[sha];
  };
  p.sha = () => gitIn(p.wt, "rev-parse", "HEAD").trim();
  return p;
}
const NEW_TEXT = { [SKILL]: "a new sentence\n" };
const SAME_PHRASE = { [SKILL]: "the old sentence, and more\n" };
const configEdit = (p) => {
  const config = JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8"));
  config.lanes[0].timeoutMinutes = 7;
  return { "trickster.config.json": JSON.stringify(config) };
};
test("a changed skill text plans _reads for the test of an unplanned lane, and `check --lane _reads` runs only it, red", T, (t) => {
  const p = project(t);
  p.change(NEW_TEXT);
  const { lanes, out } = p.plan();
  assert.deepEqual(lanes, ["docs", "_reads"], out);
  assert.match(out, /_reads:/);
  assert.match(out, /test\/lib\/reads\.test\.js/);
  assert.doesNotMatch(out, /test\/lib\/other\.test\.js/);
  const run = p.check("--lane", "_reads");
  assert.notEqual(run.status, 0, run.out);
  assert.deepEqual(p.took(), ["reads.test.js"], run.out);
});
test("a changed lane entry of the config plans _reads for the unplanned lane's test that reads the config, and it is red", T, (t) => {
  const p = project(t, { more: (log) => ({ "test/lib/reads.test.js": body(log, 'path.join(ROOT, "trickster.config.json")', '"docs/**never"') }) });
  p.change(configEdit(p));
  const { lanes, out } = p.plan();
  assert.deepEqual(lanes, ["docs", "_reads"], out);
  const run = p.check("--lane", "_reads");
  assert.notEqual(run.status, 0, run.out);
  assert.deepEqual(p.took(), ["reads.test.js"], run.out);
});
test("a root name in 180 tests runs only tests with __dirname or a repository-folder helper", { timeout: 120000 }, (t) => {
  const p = project(t, { more: (log) => ({
    ...Object.fromEntries(Array.from({ length: 178 }, (_, i) => [`test/lib/own-${i}.test.js`, 'void "trickster.config.json";\n'])),
    "test/helpers/root.js": 'module.exports.ROOT = require("node:path").join(__dirname, "..", "..");\n',
    "test/lib/other.test.js": body(log, 'path.join(ROOT, "trickster.config.json")', '"docs/**never"')
      .replace(FROM_ROOT, 'const fs = require("node:fs"), path = require("node:path");\nconst { ROOT } = require("../helpers/root");\n'),
    "test/lib/reads.test.js": body(log, 'path.join(ROOT, "trickster.config.json")', '"docs/**never"'),
  }) });
  p.change(configEdit(p));
  const { lanes, out } = p.plan();
  assert.deepEqual(lanes, ["docs", "_reads"], out);
  const line = out.split("\n").filter((one) => /^may read trickster\.config\.json: .*test files /.test(one));
  assert.equal(line.length, 1, out);
  assert.match(line[0], /178 test files name it without a repository folder/);
  assert.equal(line[0].match(/own-\d+\.test\.js/g)?.length, 3, line[0]);
  const run = p.check("--lane", "_reads");
  assert.notEqual(run.status, 0, run.out);
  assert.deepEqual(p.took(), ["other.test.js", "reads.test.js"], run.out);
});
test("name matching covers helper, open join, folder walk, concatenation and __dirname alias in a fresh project", { timeout: 120000 }, (t) => {
  const forms = [
    ["helper", 'const folder = path.join(__dirname, "..", "..", "skills", "x"); const at = name => path.join(folder, name);', 'at("modes.md")'],
    ["open", 'const name = "modes.md";', 'path.join(ROOT, "skills", "x", name)'],
    ["walk", '', 'fs.readdirSync(path.join(ROOT, "skills"))'],
    ["concat", '', 'ROOT + "/skills/x/modes.md"'],
    ["alias", 'const HERE = __dirname;', 'path.join(HERE, "..", "..", "skills", "x", "modes.md")'],
  ];
  const p = project(t, { lanes: LANES.map((lane) => lane.name === "docs" ? { ...lane, files: ["texts/**", "skills/**"] } : lane), more: (log) => ({
    "skills/x/modes.md": "the old sentence\n", "skills/y/modes.md": "another file\n", "test/lib/reads.test.js": body(log),
    ...Object.fromEntries(forms.map(([name, setup, expr]) => [`test/lib/${name}.test.js`,
      name === "walk" ? `${FROM_ROOT}${expr};\n` : `${FROM_ROOT}${setup}\n${body(log, expr, "old sentence").slice(FROM_ROOT.length)}`])),
  }) });
  p.change({ "skills/x/modes.md": "a new sentence\n" });
  const { out } = p.plan();
  for (const [name] of forms.filter(([name]) => name !== "walk")) assert.ok(out.includes(`test/lib/${name}.test.js`), out);
  assert.match(out, /may read skills\/x\/modes\.md: 1 test files walk or list skills\/ \(test\/lib\/walk\.test\.js\)/);
  const run = p.check("--lane", "_reads");
  assert.notEqual(run.status, 0, run.out);
  assert.deepEqual(p.took(), ["alias.test.js", "concat.test.js", "helper.test.js", "open.test.js"], run.out);
});
test("a folder walk and a helper read are printed, not run, and a lane without a test list is named unknown", T, (t) => {
  const tool = { name: "tool", command: `"${process.execPath}" "A.js"`, files: ["tool/**"] };
  const p = project(t, { lanes: [...LANES, tool], more: () => ({ "texts/y/helped.md": "one\n",
    "test/lib/reads.test.js": `${FROM_ROOT}fs.readdirSync(path.join(ROOT, "texts", "x"));\n`,
    "test/helpers/reader.js": `${FROM_ROOT}module.exports = () => fs.readFileSync(path.join(ROOT, "texts", "y", "helped.md"));\n` }) });
  p.change({ ...NEW_TEXT, "texts/y/helped.md": "two\n" });
  const { lanes, out } = p.plan();
  assert.deepEqual(lanes, ["docs"], out);
  assert.match(out, /may read texts\/x\/modes\.txt: 1 test files walk or list texts\//);
  assert.match(out, /may read texts\/y\/helped\.md/);
  assert.match(out, /readers unknown: tool/);
});
test("a scan error is printed, plans the _reads job, and no check ends green: nothing runs", T, (t) => {
  const p = project(t);
  const module = path.resolve(__dirname, "../../scripts/lanes/readers.js");
  put(p.dir, "unread.cjs", `require(${JSON.stringify(module)}).readersOf = () => () => ({ readers: {}, readLines: ["reads not scanned: EACCES"], unread: "reads not scanned: EACCES" });\n`);
  p.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS} --require "${path.join(p.dir, "unread.cjs").replace(/\\/g, "/")}"`;
  p.change(NEW_TEXT);
  const { lanes: planned, out } = p.plan();
  assert.deepEqual(planned, ["docs", "_reads"], out);
  assert.match(out, /reads not scanned: /);
  for (const args of [["--lane", "_reads"], []]) {
    const run = p.check(...args);
    assert.notEqual(run.status, 0, run.out);
    assert.match(run.out, /reads not scanned: [^]*no lane ran/);
    assert.deepEqual(p.took(), [], run.out);
  }
});
test("a version file whose only change is the version has no readers; another change of it has", T, (t) => {
  const manifest = (name, version) => JSON.stringify({ name, version });
  const p = project(t, { more: (log) => ({ "package.json": manifest("a", "1.0.0"),
    "test/lib/other.test.js": body(log, 'path.join(ROOT, "package.json")', "a") }) });
  p.change({ ...NEW_TEXT, "package.json": manifest("a", "1.0.1") });
  const first = p.plan();
  assert.match(first.out, /test\/lib\/reads\.test\.js/);
  assert.doesNotMatch(first.out, /test\/lib\/other\.test\.js/);
  p.change({ "package.json": manifest("b", "1.0.1") });
  assert.deepEqual(p.plan().lanes, ["docs", "lib", "rest"]); // #1456: in no lane, so every lane
});
test("a reader lane this clone has not approved stops the check before any lane runs", T, (t) => {
  const p = project(t);
  put(p.trust, "approvals.json", "{}");
  const { seed } = require("../helpers/lanes");
  seed(p, [LANES[0].command, LANES[2].command]);
  p.change(SAME_PHRASE);
  const run = p.check();
  assert.notEqual(run.status, 0, run.out);
  assert.match(run.out, /Unapproved lanes[^]*\blib\b/);
  assert.deepEqual(p.took(), [], run.out);
});
test("on the local route `check` runs a reader lane alone, stays complete, posts, and saves and reuses no green for it", T, (t) => {
  const p = project(t);
  p.change(SAME_PHRASE); p.push();
  const run = p.check();
  assert.equal(run.status, 0, run.out);
  assert.deepEqual(p.took(), ["d.test.js", "reads.test.js"], run.out);
  const entry = p.entry(p.sha());
  assert.equal(entry.complete, true, run.out);
  assert.deepEqual(entry.lanes, ["docs"]);
  assert.ok(p.calls().some((args) => args[0] === "api" && args[1].includes("/statuses/") && args.includes("POST")), "no status posted");
  const again = p.check();
  assert.equal(again.status, 0, again.out);
  assert.ok(p.took().includes("reads.test.js"), `a reader green was reused:\n${again.out}`);
});
test("on the local route `ship` runs a reader lane and finishes", T, (t) => {
  const p = project(t);
  p.change(SAME_PHRASE);
  const run = p.run("ship", p.args, { env: p.env });
  assert.equal(run.status, 0, p.say(run));
  assert.ok(p.took().includes("reads.test.js"), p.say(run));
});
test("the merge gate runs the reader as the check does and saves no green for it", T, (t) => {
  const p = project(t);
  p.change(SAME_PHRASE); const sha = p.sha(); p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.took(), ["d.test.js", "reads.test.js"], p.say(run));
  assert.deepEqual(p.entry(sha).lanes, ["docs"]);
});
test("the merge gate is red and does not merge when a reader is red", T, (t) => {
  const p = project(t);
  p.change(NEW_TEXT); p.publish();
  const run = p.merge();
  assert.notEqual(run.status, 0, p.say(run));
  assert.equal(p.merged(), false, p.say(run));
  assert.deepEqual(p.took(), ["d.test.js", "reads.test.js"], p.say(run));
});
test("a lane the profile narrows runs its readers too: they are merged into its affected files", T, (t) => {
  const p = journey(t, { prGate: { ci: "github", requiredChecks: NAMES } });
  put(p.main, "test/lib/b.test.js", `${fs.readFileSync(path.join(p.main, "test/lib/b.test.js"), "utf8")}require("node:path").join(__dirname, "..", "..", "tool", "t.js");\n`);
  p.git("add", "-A"); p.git("commit", "-qm", "b reads a tool file"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "main");
  p.commit(edit("src/lib/one.js", "tool/t.js"));
  const run = p.light();
  assert.equal(run.status, 0, run.out);
  assert.deepEqual(p.took(), ["a.test.js", "b.test.js"], run.out);
});
for (const route of ["check", "merge"]) for (const evidence of ["lane", "files"]) {
  test(`a selected reader lane ignores stale ${evidence} greens in ${route}`, { timeout: 120000 }, (t) => {
    const p = project(t, { lanes: LANES.map((lane) => ({ ...lane, cache: true })) });
    p.change({ "test/lib/other.test.js": `${body(path.join(p.dir, "ran.log"))}\n` });
    const seed = p.check();
    assert.equal(seed.status, 0, seed.out);
    assert.ok(p.entry(p.sha()).lanes.includes("lib"), seed.out);
    assert.deepEqual(p.took(), ["other.test.js", "reads.test.js"], seed.out);
    for (const changed of [SAME_PHRASE, null, NEW_TEXT]) {
      if (changed) p.change(changed);
      if (evidence === "files") fs.rmSync(path.join(p.trust, "checks.json"), { force: true });
      if (route === "merge") p.publish();
      const merged = p.calls().filter((args) => args[0] === "pr" && args[1] === "merge").length;
      const run = route === "check" ? p.check() : p.merge(), out = p.say(run);
      assert.equal(run.status === 0, changed !== NEW_TEXT, out);
      assert.ok(p.took().includes("reads.test.js"), out);
      if (changed === NEW_TEXT) assert.equal(p.calls().filter((args) => args[0] === "pr" && args[1] === "merge").length, merged, out);
    }
  });
}
test("makePlan reports a config change whose configLanes input was omitted", { timeout: 120000 }, () => {
  const config = { lanes: LANES, fallbackLane: "" };
  const readers = () => ({ readers: {}, readLines: [] });
  assert.match(reachLines(makePlan(config, ["trickster.config.json"], { readers })).join("\n"), /configLanes.*(?:missing|not supplied|required)/);
  assert.doesNotMatch(reachLines(makePlan(config, ["trickster.config.json"], { readers, configLanes: [] })).join("\n"), /configLanes/);
});
