// #790 setup links ignored tool folders (docs/specs/setup-sweep.md, "Linked tool folders").
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, saveCopy, minimalConfig, ROOT } = require("../helpers/project");
const { nodeApp } = require("../helpers/node-app");

const T = { timeout: 120000 };
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const put = (root, name, text = "") => {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const ignore = (root, ...lines) => fs.appendFileSync(path.join(root, ".gitignore"), `${lines.join("\n")}\n`);
const proposed = (p) => [...(p.detect().answers.extras.linkDirs || [])].sort();

test("detect proposes the ignored node_modules, .venv and venv folders, at the root and in subfolders, and nothing else", T, (t) => {
  const p = nodeApp(t);
  ignore(p.main, ".venv/", "api/venv/", "dist/", ".trickster/", ".claude/worktrees/");
  put(p.main, "web/package.json", "{}");
  put(p.main, "api/app.py");
  put(p.main, "lib/venv/index.js"); // not ignored: a source folder, already in every worktree
  for (const file of ["node_modules/dep/node_modules/x.js", "web/node_modules/x.js", ".venv/pyvenv.cfg", "api/venv/pyvenv.cfg",
    "dist/out.js", ".trickster/pkg/node_modules/x.js", ".claude/worktrees/one/node_modules/x.js"]) put(p.main, file);
  const before = p.snapshot();
  assert.deepEqual(proposed(p), [".venv", "api/venv", "node_modules", "web/node_modules"]);
  assert.deepEqual(p.snapshot(), before, "nothing written");
});

test("detect proposes a .venv that only its own .gitignore ignores", T, (t) => {
  const p = nodeApp(t);
  put(p.main, ".venv/.gitignore", "*\n");
  put(p.main, ".venv/pyvenv.cfg");
  assert.deepEqual(proposed(p), [".venv"]);
});

test("detect proposes an ignored folder holding pyvenv.cfg, whatever its name, never the state folder", T, (t) => {
  const p = nodeApp(t, { scripts: {} });
  ignore(p.main, "py312/", ".trickster/");
  put(p.main, "py312/pyvenv.cfg");
  put(p.main, ".trickster/env/pyvenv.cfg");
  assert.deepEqual(proposed(p), ["py312"]);
});

// lane text never makes a tool folder: a lane that builds a folder and then runs from it would share its output
const BUILT = ["build/bin/tests", "out/bin/app", "Build2/bin/t", "dist/bin/cli.js", ".tools/bin/x", "env311/Scripts/python.exe"];
const BUILT_LANES = ["cmake --build build && build/bin/tests", "make && out/bin/app --test",
  "cmake -S . -B Build2 && cmake --build Build2 && ./Build2/bin/t", "npm run build && ./dist/bin/cli.js --self-test",
  ".tools/bin/x --all", "env311\Scripts\python -m pytest"]
  .map((command, i) => ({ name: `built${i}`, command, files: ["**"] }));

test("detect proposes nothing for a folder a lane only runs a program from", T, (t) => {
  const p = nodeApp(t, { scripts: {} });
  ignore(p.main, "build/", "out/", "Build2/", "dist/", ".tools/", "env311/");
  for (const file of BUILT) put(p.main, file);
  put(p.main, "trickster.config.json", minimalConfig({ lanes: BUILT_LANES }));
  assert.deepEqual(proposed(p), []);
});

// outputs a lane writes: linked, the gate's worktree would share them with the main checkout. Several hold a built CLI
// in bin/, and the lanes only pass them as arguments, whatever their name or casing
const OUTPUTS = ["build/app.js", "dist/bin/cli.js", "coverage/lcov.info", "lib/bin/cli.js", "esm/bin/cli.mjs", "web/Dist/bin/cli.js"];
const OUTPUT_DIRS = ["build/", "dist/", "coverage/", "lib/", "esm/", "web/Dist/"];
const OUTPUT_LANES = ["npm run build", "node --test dist/", "c8 --report-dir coverage npm test", "tsc && node --test lib/",
  "node esm/bin/cli.mjs", "node web/Dist/bin/cli.js"]
  .map((command, i) => ({ name: `out${i}`, command, files: ["**"] }));

test("detect never proposes a build or report folder a lane names", T, (t) => {
  const p = nodeApp(t, { scripts: {} });
  ignore(p.main, ...OUTPUT_DIRS);
  for (const file of OUTPUTS) put(p.main, file);
  put(p.main, "trickster.config.json", minimalConfig({ lanes: OUTPUT_LANES }));
  assert.deepEqual(proposed(p), []);
});

test("setup --answers writes devEnv.linkDirs, keeps it when the answer is left out, and keeps the other devEnv keys", T, (t) => {
  const p = nodeApp(t);
  const { answers } = p.detect();
  put(p.main, "trickster.config.json", minimalConfig({ devEnv: { start: "npm run dev" } }));
  const done = p.apply({ ...answers, extras: { ...answers.extras, linkDirs: ["node_modules", ".venv"] } });
  assert.equal(done.code, 0, done.text);
  const written = { start: "npm run dev", linkDirs: ["node_modules", ".venv"] };
  assert.deepEqual(read(p.config).devEnv, written);
  const { linkDirs, ...extras } = answers.extras;
  assert.equal(p.apply({ ...answers, extras }).code, 0);
  assert.deepEqual(read(p.config).devEnv, written);
});

test("a re-run proposes the saved linkDirs plus the ignored tool folders they miss", T, (t) => {
  const p = nodeApp(t);
  put(p.main, "trickster.config.json", minimalConfig({ devEnv: { linkDirs: ["shared"] } }));
  put(p.main, "web/node_modules/x.js");
  assert.deepEqual(proposed(p), ["shared", "web/node_modules"]);
});

/** A set-up project (pinned copy saved) with these ignored files; `flags()` is what doctor --setup says on linkDirs */
function configured(t, files, extra) {
  const p = project(t, { config: minimalConfig(extra) });
  ignore(p.main, "node_modules/", ".venv/");
  for (const file of files) put(p.main, file);
  saveCopy(p.main);
  p.flags = () => require(path.join(ROOT, "scripts", "checks", "setup.js")).setupChecks(p.main)
    .filter((one) => one.level !== "ok" && /linkDirs/.test(one.text));
  return p;
}

test("doctor --setup warns, naming each ignored tool folder the gate would not link", T, (t) => {
  const p = configured(t, ["node_modules/x.js", ".venv/pyvenv.cfg", "web/node_modules/x.js"]);
  const flags = p.flags();
  assert.deepEqual(flags.map((one) => one.level), flags.map(() => "warn"));
  const said = flags.map((one) => one.text).join("\n");
  assert.match(said, /\.venv/);
  assert.match(said, /web\/node_modules/);
});

test("doctor --setup flags the root node_modules a linkDirs list drops, and nothing once every folder is covered", T, (t) => {
  const p = configured(t, ["node_modules/x.js", ".venv/pyvenv.cfg"], { devEnv: { linkDirs: [".venv"] } });
  assert.match(p.flags().map((one) => one.text).join("\n"), /node_modules/);
  put(p.main, "trickster.config.json", minimalConfig({ devEnv: { linkDirs: [".venv", "node_modules"] } }));
  assert.deepEqual(p.flags(), []);
  // no list: the gate links the root node_modules by default, so nothing is missing
  fs.rmSync(path.join(p.main, ".venv"), { recursive: true, force: true, maxRetries: 5 });
  put(p.main, "trickster.config.json", minimalConfig());
  assert.deepEqual(p.flags(), []);
});

test("doctor --setup does not flag a build or report folder a lane names", T, (t) => {
  const p = configured(t, OUTPUTS, { lanes: OUTPUT_LANES, fallbackLane: "out0" });
  ignore(p.main, ...OUTPUT_DIRS);
  assert.deepEqual(p.flags(), []);
});
