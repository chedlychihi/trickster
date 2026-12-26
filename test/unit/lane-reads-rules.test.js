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
