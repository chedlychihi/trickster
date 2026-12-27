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

test("a path built under the file's exact folder with its base name quoted reads it; either half alone does not", T, (t) => {
  const under = 'const at = (name) => path.join(ROOT, "skills", "x", name);';
  assert.deepEqual(read(t, { both: `${under}\nat("modes.md");`, folder: `${under}\nat("plan.md");`, name: 'const n = "modes.md";' }, SKILL), ["both"]);
});

test("an unquoted path in a comment is no read", T, (t) => {
  assert.deepEqual(read(t, { note: `// reads ${SKILL}`, real: `fs.readFileSync("${SKILL}");` }, SKILL), ["real"]);
});

test("a root-level file counts only from __dirname or a constant built from it, also one a helper exports", T, (t) => {
  const helper = { "test/helpers/root.js": `${FROM_ROOT}module.exports = { BASE: ROOT };\n` };
  assert.deepEqual(read(t, { dir: 'path.join(__dirname, "..", "..", "trickster.config.json");', constant: 'path.join(ROOT, "trickster.config.json");',
    helper: 'const { BASE } = require("../helpers/root");\npath.join(BASE, "trickster.config.json");',
    temp: 'const dir = fs.mkdtempSync("own-");\npath.join(dir, "trickster.config.json");' }, "trickster.config.json", helper),
  ["constant", "dir", "helper"]);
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

test("a require of a JSON file reads it", T, (t) => {
  assert.deepEqual(read(t, { form: 'require("../../hooks/hooks.json");', other: 'require("./hooks.json");' }, "hooks/hooks.json",
    { "hooks/hooks.json": "{}" }), ["form"]);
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

test("a root name is unsure only in files naming it, never from empty text or dot paths", { timeout: 120000 }, (t) => {
  const root = tree(t, { "root.json": "{}", "test/lib/empty.test.js": "", "test/lib/dot.test.js": 'const at = ".";',
    "test/lib/blank.test.js": 'const at = "";', "test/lib/named.test.js": 'const at = "root.json";',
    "test/helpers/dot.js": 'module.exports = ".";', "test/helpers/named.js": 'module.exports = "root.json";' });
  const plan = makePlan({ lanes: [LANE], fallbackLane: "" }, ["root.json"], { readers: readersOf(root, [LANE]) });
  assert.deepEqual(plan.readers, {});
  assert.deepEqual(plan.readLines, ["may read root.json: 1 test files name it without a proven repository root (test/lib/named.test.js)",
    "may read root.json: 1 test helper files name it (test/helpers/named.js)"]);
});

test("native realpath roots and parameter defaults retain their repository anchor", { timeout: 120000 }, (t) => {
  assert.deepEqual(read(t, {
    native: 'const BASE = fs.realpathSync.native(path.join(__dirname, "..", ".."));\npath.join(BASE, "trickster.config.json");',
    default: 'const config = (root = ROOT) => path.join(root, "trickster.config.json");',
    foreign: 'const config = (root = "own") => path.join(root, "trickster.config.json");',
  }, "trickster.config.json"), ["default", "native"]);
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
