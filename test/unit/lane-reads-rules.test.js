// early: checks what this project's own tests read
// #1400 (docs/specs/tests-that-read-it.md, Test plan "Rules"): what counts as a read.
// Interface chosen by these tests: `readersOf(root, lanes, { now })` in scripts/lanes/readers.js returns the `readers`
// input of `makePlan(config, files, { readers })`, whose plan has `readers: { <lane>: [test files] }`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, PIN, gitIn } = require("../helpers/project");
const { put } = require("../helpers/lanes");
const { makePlan, allLanes, reachLines } = require("../../scripts/lanes/plan");
const T = { timeout: 120000 };
const LANE = { name: "lib", command: `"${process.execPath}" --test --test-timeout=60000`, files: ["test/lib/**"], testGlob: "test/lib/*.test.js" };
const SKILL = "skills/x/modes.md";
const FROM_ROOT = 'const fs = require("node:fs"), path = require("node:path");\nconst ROOT = path.join(__dirname, "..", "..");\n';
// Rules: what counts as a read
const MODULE = path.join(ROOT, "scripts", "lanes", "readers.js");
const readersOf = (root, lanes, options) => {
  assert.ok(fs.existsSync(MODULE), "scripts/lanes/readers.js is not built");
  return require(MODULE).readersOf(root, lanes, options);
};
/** a tracked tree holding `files` */
function tree(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "trickster reads é ü "));
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  for (const [file, text] of Object.entries(files)) put(root, file, text);
  gitIn(root, "init", "-q"); gitIn(root, "add", "-A");
  return root;
}
/** the lib lane's readers of `changed` where each of `tests` is test/lib/<name>.test.js */
function read(t, tests, changed, more = {}) {
  const root = tree(t, { [SKILL]: "x", "trickster.config.json": "{}", ...more,
    ...Object.fromEntries(Object.entries(tests).map(([name, text]) => [`test/lib/${name}.test.js`, `${FROM_ROOT}${text}\n`])) });
  const config = { trickster: PIN, lanes: [LANE], fallbackLane: "" };
  const plan = makePlan(config, [changed], { readers: readersOf(root, allLanes(config)) });
  assert.deepEqual(plan.lanes, [], "a reader is never a planned lane");
  return (plan.readers?.lib || []).map((file) => path.basename(file, ".test.js")).sort();
}
test("a quoted path, a comma-joined path and a template string after ${NAME}/ each read the file", T, (t) => {
  assert.deepEqual(read(t, { quoted: `fs.readFileSync("${SKILL}");`, joined: 'path.join(ROOT, "skills", "x", "modes.md");',
    template: `fs.readFileSync(\`\${ROOT}/${SKILL}\`);`, none: 'path.join(ROOT, "skills", "x", "plan.md");' }, SKILL),
  ["joined", "quoted", "template"]);
});
test("a repeated base name needs its folder name as another whole word", { timeout: 120000 }, (t) => {
  const under = 'const at = (name) => path.join(ROOT, "skills", "x", name);';
  assert.deepEqual(read(t, { both: `${under}\nat("modes.md");`, folder: `${under}\nat("plan.md");`, name: 'const n = "modes.md";',
    longer: 'void "prefix-modes.md"; void "x";',
    folderPart: 'void "modes.md"; void "extra-x";', words: 'const x = "modes.md";' }, SKILL,
  { "skills/y/modes.md": "another" }), ["both", "words"]);
});
test("comments name a file too: the raw text is scanned", { timeout: 120000 }, (t) => {
  assert.deepEqual(read(t, { note: `// reads ${SKILL}`, block: `/* reads\n${SKILL}\n*/`, none: "// reads plan.md" }, SKILL), ["block", "note"]);
});
test("a regex literal that looks like a comment opener hides no read", { timeout: 120000 }, (t) => {
  const reads = `fs.readFileSync("${SKILL}");`;
  assert.deepEqual(read(t, { line: `void /https?:\\/\\//; ${reads}`, block: `void /[/*]/;\n${reads}\n// */` }, SKILL), ["block", "line"]);
});
test("a name built from a quoted stem, the extension and the folder is printed, not run", { timeout: 120000 }, (t) => {
  const target = "scripts/hooks/trust-guard.js";
  const built = 'const at = (name) => path.join(ROOT, "scripts", "hooks", `${name}.js`);\n';
  const root = tree(t, { [target]: "", "test/lib/built.test.js": `${built}at("trust-guard");`,
    "test/lib/bare.test.js": 'void "trust-guard";', "test/lib/other.test.js": `${built}at("run");`,
    "test/helpers/built.js": `${built}module.exports = at('trust-guard');` });
  const plan = readersOf(root, [LANE])([target]);
  assert.deepEqual(plan.readers, {});
  assert.deepEqual(plan.readLines, [
    `may read ${target}: 1 test files hold its stem, extension and folder (test/lib/built.test.js)`,
    `may read ${target}: 1 test helper files name it (test/helpers/built.js)`]);
});
test("a unique file name runs its test without a folder or a root proof", { timeout: 120000 }, (t) => {
  assert.deepEqual(read(t, { name: 'void "modes.md";' }, SKILL), ["name"]);
});
test("a scan over 20 seconds reads nothing and says so", T, (t) => {
  const root = tree(t, { "test/lib/a.test.js": `require("node:fs").readFileSync("${SKILL}");\n`, "test/lib/b.test.js": "", [SKILL]: "x" });
  let at = 0;
  const config = { lanes: [LANE], fallbackLane: "" };
  const plan = makePlan(config, [SKILL], { readers: readersOf(root, allLanes(config), { now: () => (at += 15000) }) });
  assert.deepEqual(plan.readers?.lib || [], []);
  assert.match(reachLines(plan).join("\n"), /reads not scanned: .*20 seconds/);
});
const NESTED = "a/b.md";
for (const [form, text] of [["a __dirname chain of parts", 'path.join(__dirname, "..", "..", "a", "b.md");'],
  ["a __dirname chain as one string", 'path.join(__dirname, "../../a/b.md");'],
  ["a ${__dirname} template", 'require("node:fs").readFileSync(`${__dirname}/../../a/b.md`);']]) {
  test(`${form} reads a file in a folder`, T, (t) => {
    assert.deepEqual(read(t, { form: text, other: 'path.join(__dirname, "a", "c.md");' }, NESTED, { [NESTED]: "x" }), ["form"]);
  });
}
test("a require of a JSON file names it even with a different relative path", T, (t) => {
  assert.deepEqual(read(t, { form: 'require("../../hooks/hooks.json");', other: 'require("./hooks.json");' }, "hooks/hooks.json",
    { "hooks/hooks.json": "{}" }), ["form", "other"]);
});
test("on this repository a __dirname chain and a required JSON file are readers", T, () => {
  for (const [changed, file] of [["dashboard-src/board/done/done.css", "test/dashboard/done-section.test.js"],
    ["hooks/hooks.json", "test/unit/secret-read-gate.test.js"]])
    assert.ok(Object.values(real(changed).readers).flat().includes(file), `${file} is not selected for ${changed}`);
});
test("a lane left to GitHub CI as unapproved takes its readers with it", T, () => {
  const { leaveOut } = require("../../scripts/lanes/end-check");
  const plan = { lanes: [], readers: { lib: ["test/lib/a.test.js"] } };
  assert.deepEqual(leaveOut({ config: { prGate: { ci: "github" } } }, { noPost: true, story: "1" }, plan, [{ name: "lib" }]), ["lib"]);
  assert.deepEqual(plan.readers, {});
});
// The two changes that turned main red (PR 718, PR 716), on this repository's own tree
const real = (file, options) => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8"));
  return makePlan(config, [file], { readers: readersOf(ROOT, allLanes(config)), ...options });
};
test("on this repository a modes.md change selects its readers in lane lib, which the globs do not pick", T, () => {
  const plan = real("skills/orchestrate/modes.md");
  assert.ok(!plan.lanes.some((lane) => lane.name === "lib"), "lib is planned");
  for (const file of ["test/lib/night-over-questions.test.js", "test/lib/night-start.test.js"])
    assert.ok(plan.readers?.lib?.includes(file), `${file} is not selected: ${JSON.stringify(plan.readers?.lib)}`);
});
test("on this repository a config change of another lane selects its reader in lane codex, which the plan does not pick", T, () => {
  const plan = real("trickster.config.json", { configLanes: ["docs"] });
  assert.ok(!plan.lanes.some((lane) => lane.name === "codex"), "codex is planned");
  assert.ok(plan.readers?.codex?.includes("test/codex/faster-ship.test.js"), JSON.stringify(plan.readers?.codex));
});
test("a root name in at most 40 tests needs no root proof; helpers are still printed", { timeout: 120000 }, (t) => {
  const root = tree(t, { "root.json": "{}", "test/lib/empty.test.js": "", "test/lib/dot.test.js": 'const at = ".";',
    "test/lib/blank.test.js": 'const at = "";', "test/lib/named.test.js": 'const at = "root.json";',
    "test/helpers/dot.js": 'module.exports = ".";', "test/helpers/named.js": 'module.exports = "root.json";' });
  const plan = makePlan({ lanes: [LANE], fallbackLane: "" }, ["root.json"], { readers: readersOf(root, [LANE]) });
  assert.deepEqual(plan.readers, { lib: ["test/lib/named.test.js"] });
  assert.deepEqual(plan.readLines, ["may read root.json: 1 test helper files name it (test/helpers/named.js)"]);
});
test("folder walkers are counted once with three examples even when only the top folder is named", { timeout: 120000 }, (t) => {
  const tests = Object.fromEntries(["a", "b", "c", "d"].map((name) => [`test/lib/${name}.test.js`, 'walk("skills");']));
  const root = tree(t, { ...tests, [SKILL]: "x" });
  const plan = readersOf(root, [LANE])([SKILL]);
  assert.deepEqual(plan.readers, {});
  assert.deepEqual(plan.readLines, ["may read skills/x/modes.md: 4 test files walk or list skills/ (test/lib/a.test.js, test/lib/b.test.js, test/lib/c.test.js)"]);
});
test("40 root-name tests run, 41 need a repository folder, and overlapping lanes count a test once", { timeout: 120000 }, (t) => {
  for (const n of [40, 41]) {
    const root = tree(t, { "root.json": "{}", ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`test/lib/${i}.test.js`, 'void "root.json";'])) });
    const plan = readersOf(root, [LANE, { ...LANE, name: "other" }])(["root.json"]);
    assert.equal(plan.readers.lib?.length || 0, n === 40 ? 40 : 0);
    assert.equal(plan.readLines.length, n === 40 ? 0 : 1);
    if (n === 41) assert.match(plan.readLines[0], /^may read root.json: 41 test files /);
  }
});
test("a setup SKILL.md change selects allow-later on this repository", { timeout: 120000 }, () => {
  assert.ok(real("skills/setup/SKILL.md").readers.install?.includes("test/install/allow-later.test.js"));
});
test("words that are not real test files make only their lane unknown, and the scan continues", { timeout: 120000 }, (t) => {
  const root = tree(t, { [SKILL]: "x", "test/lib/a.test.js": `void "${SKILL}";` });
  const head = LANE.command;
  for (const suffix of ["&& node b.js", "--test-concurrency=1", `test/lib/${"missing"}.test.js`]) {
    const lanes = [LANE, { name: "unknown", files: [], command: `${head} test/lib/a.test.js ${suffix}` }];
    const plan = readersOf(root, lanes)([SKILL]);
    assert.equal(plan.unread, undefined, suffix);
    assert.deepEqual(plan.readers, { lib: ["test/lib/a.test.js"] }, suffix);
    assert.deepEqual(plan.readLines, ["readers unknown: unknown"], suffix);
  }
});
test("an actual read error discards every reader and keeps its reason", { timeout: 120000 }, (t) => {
  const root = tree(t, { [SKILL]: "x", "test/lib/a.test.js": `void "${SKILL}";`, "test/lib/b.test.js": "" });
  const original = fs.readFileSync;
  t.mock.method(fs, "readFileSync", (file, ...args) => {
    if (path.basename(String(file)) === "b.test.js") throw Object.assign(new Error("EACCES test file"), { code: "EACCES" });
    return original(file, ...args);
  });
  const plan = readersOf(root, [LANE])([SKILL]);
  assert.deepEqual(plan.readers, {});
  assert.match(plan.unread, /reads not scanned: EACCES test file/);
});
test("a behind-base lane discards both retained and file-cache greens when the base changed a text it reads", { timeout: 120000 }, (t) => {
  const { journey, edit } = require("../helpers/affected");
  const p = journey(t, { cache: true });
  const file = "texts/x/modes.txt";
  p.onBase(file, "old sentence");
  const target = "test/lib/b.test.js";
  p.onBase(target, `${fs.readFileSync(path.join(p.main, target), "utf8")}\nrequire("node:test")("text", { timeout: 120000 }, () => {
    require("node:fs").appendFileSync(${JSON.stringify(path.join(p.wt, ".trickster-count-ran"))}, "b.test.js\\n");
    require("node:assert/strict").match(require("node:fs").readFileSync("${file}", "utf8"), /old sentence/);
  });\n`);
  gitIn(p.wt, "merge", "-q", "main");
  p.commit(edit("src/lib/one.js"));
  const seed = p.run("check", []);
  assert.equal(seed.status, 0, p.say(seed));
  assert.ok(p.entry(gitIn(p.wt, "rev-parse", "HEAD").trim()).lanes.includes("lib"));
  assert.ok(p.took().includes("b.test.js"));
  p.onBase(file, "new sentence"); p.publish();
  const run = p.merge(), out = p.say(run);
  assert.notEqual(run.status, 0, out);
  assert.match(out, /lib: base changed texts\/x\/modes\.txt/);
  assert.ok(p.took().includes("b.test.js"), out);
  assert.equal(p.merged(), false, out);
});
test("a narrowed local:none check is red before any lane when the reader scan is unread", { timeout: 120000 }, async (t) => {
  const { journey, edit } = require("../helpers/affected");
  const p = journey(t);
  p.commit(edit("src/lib/one.js"));
  t.mock.method(require("../../scripts/ship/profile-gate"), "printAt", () => ({ name: "quick", github: true, knobs: { local: "none" } }));
  t.mock.method(require(MODULE), "readersOf", () => () => ({ readers: {}, readLines: ["reads not scanned: EACCES"], unread: "reads not scanned: EACCES" }));
  await assert.rejects(require("../../scripts/lanes/check").runCheck(require("../../scripts/ship/context").context(p.wt), { light: true }, { post: false }),
    /reads not scanned: EACCES.*no lane ran/);
  assert.deepEqual(p.took(), []);
});
test("on this repository the native root and default root config readers are selected", { timeout: 120000 }, () => {
  const plan = real("trickster.config.json", { configLanes: ["docs"] });
  for (const file of ["test/unit/lane-folders.test.js", "test/unit/lane-guard.test.js"])
    assert.ok(plan.readers?.unit?.includes(file), `${file} is missing`);
});
test("one reader scan reads each file and lists each folder once, with one tracked tree for all lanes and queries", { timeout: 120000 }, () => {
  const probe = String.raw`
    const fs = require("node:fs"), path = require("node:path"), cp = require("node:child_process");
    const root = process.argv[1], config = JSON.parse(fs.readFileSync(path.join(root, "trickster.config.json"), "utf8"));
    const starts = [], exec = cp.execFileSync;
    cp.execFileSync = function (file, args, ...rest) {
      if (file === "git" && args.includes("ls-files")) starts.push(args);
      return exec.call(this, file, args, ...rest);
    };
    const { readersOf } = require(path.join(root, "scripts/lanes/readers"));
    const { allLanes } = require(path.join(root, "scripts/lanes/plan"));
    const counts = {};
    for (const method of ["readFileSync", "readdirSync", "statSync", "lstatSync"]) {
      const original = fs[method], seen = counts[method] = new Map();
      fs[method] = function (file, ...args) {
        const key = path.resolve(String(file));
        seen.set(key, (seen.get(key) || 0) + 1);
        return original.call(this, file, ...args);
      };
    }
    const read = readersOf(root, allLanes(config));
    const first = read(["skills/orchestrate/modes.md", "trickster.config.json"]);
    const second = read(["skills/orchestrate/modes.md"]);
    process.stdout.write(JSON.stringify({ starts: starts.length, errors: [...first.readLines, ...second.readLines].filter((line) => line.startsWith("reads not scanned:")),
      duplicates: Object.fromEntries(Object.entries(counts).map(([method, seen]) => [method, [...seen].filter(([, n]) => n > 1).slice(0, 5)])) }));
  `;
  const run = require("node:child_process").spawnSync(process.execPath, ["-e", probe, ROOT], {
    cwd: os.tmpdir(), encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, NODE_OPTIONS: "" },
  });
  assert.equal(run.status, 0, run.stderr);
  const measured = JSON.parse(run.stdout);
  assert.deepEqual(measured.errors, []);
  assert.deepEqual(measured.duplicates, { readFileSync: [], readdirSync: [], statSync: [], lstatSync: [] });
  assert.equal(measured.starts, 1, "lane expansion must share the scan's tracked tree");
});
