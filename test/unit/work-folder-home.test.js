// A builder's work folder lies in the main checkout's devEnv.worktreeRoot: a temp clean-up emptied about a hundred of
// them in the scratchpad on 2026-12-29.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN, project, minimalConfig, tryGit } = require("../helpers/project");
const { rules } = require("../../scripts/story/cards");
const { FORMAT, withDefaults } = require("../../scripts/lib/config");

const slashes = (text) => text.replaceAll("\\", "/");

test("the builder's card names a folder in the main checkout, also when asked from a worktree", { timeout: 60000 }, (t) => {
  const { main, wt } = project(t);
  const config = (devEnv) => withDefaults({ version: FORMAT, trickster: PIN, project: { name: "x", brief: "A shop." }, ...(devEnv ? { devEnv } : {}) });
  const folder = `${slashes(fs.realpathSync.native(main))}/.claude/worktrees/<short-name>`;
  for (const root of [main, wt]) assert.ok(slashes(rules("builder", { root: fs.realpathSync.native(root), config: config() })).includes(folder), `from ${root}: ${folder}`);
  const own = slashes(path.resolve(main, "..", "work"));
  assert.ok(slashes(rules("builder", { root: main, config: config({ worktreeRoot: own }) })).includes(`${own}/<short-name>`), "the setting moves it");
});

test("no agent, skill or rule sends a work folder to the scratchpad", () => {
  const files = ["agents", "skills", "rules"].flatMap((dir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).filter((name) => name.endsWith(".md")).map((name) => path.join(dir, name)));
  const wrong = files.flatMap((file) => fs.readFileSync(path.join(ROOT, file), "utf8").split(/\r?\n/)
    .filter((line) => /\b(worktrees?|checkout of a branch)\b.*scratchpad/i.test(line)).map((line) => `${file}: ${line}`));
  assert.deepEqual(wrong, []);
});

test("setup makes git ignore the work folder once; a folder outside the project adds no line", { timeout: 120000 }, (t) => {
  const p = project(t, { config: null });
  const setup = require("../../scripts/install/setup");
  const { answers } = setup.detect(p.main, { env: { PATH: p.dir }, home: p.dir });
  const apply = () => assert.equal(setup.apply(p.main, answers, { out: () => {}, err: () => {} }), 0);
  const lines = (wanted) => fs.readFileSync(path.join(p.main, ".gitignore"), "utf8").split(/\r?\n/).filter((line) => line.includes(wanted));
  apply();
  apply();
  assert.deepEqual(lines("worktrees"), ["/.claude/worktrees/"]);
  const file = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), devEnv: { worktreeRoot: "../work é" } }));
  apply();
  assert.deepEqual(lines("work é"), []);
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), devEnv: { worktreeRoot: "work" } }));
  apply();
  const ignored = (name) => tryGit(p.main, "check-ignore", "-q", "--no-index", "--", name).status === 0;
  assert.deepEqual([ignored("work/a/x.js"), ignored("lib/work/x.js")], [true, false], "the folder at the top, never a source folder of the same name");
});

test("doctor --setup warns while git does not ignore the work folder", { timeout: 120000 }, (t) => {
  const warned = (p) => require("../../scripts/checks/setup").setupChecks(p.main, { env: process.env }).filter((one) => /work folder/.test(one.text)).map((one) => one.level);
  const p = project(t);
  assert.deepEqual(warned(p), ["warn"]);
  fs.appendFileSync(path.join(p.main, ".gitignore"), "\n.claude/worktrees/\n");
  assert.deepEqual(warned(p), []);
  assert.deepEqual(warned(project(t, { config: minimalConfig({ devEnv: { worktreeRoot: "../work é" } }) })), [], "outside the project: nothing to ignore");
});
