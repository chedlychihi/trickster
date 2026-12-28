// #1389: a working folder a program still uses is left whole and tried again; a hand-off that stays is not named as moved.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { once } = require("node:events");
const { spawn } = require("node:child_process");
const { projectTemplate, minimalConfig } = require("../helpers/project");
const { dropFolder, takeHandoffs } = require("../../scripts/story/worktree-do");

const template = projectTemplate({ config: minimalConfig({ branches: { base: "main" } }) });
test.after(() => { try { template.check(); } finally { template.dispose(); } });
const LIMIT = { timeout: 120000 };
const windows = { ...LIMIT, skip: process.platform !== "win32" && "only Windows refuses to move a folder a program works in" };

/** A project with a worktree that holds a file and a link to a folder of the main checkout */
function setup(t) {
  const p = template.copy(t), tree = p.wt; // the copy brings a worktree on feature/x
  fs.mkdirSync(path.join(p.main, "shared"));
  fs.symlinkSync(path.join(p.main, "shared"), path.join(tree, "shared"), "junction");
  const listed = () => p.git("worktree", "list", "--porcelain").includes("branch refs/heads/feature/x");
  return { p, tree, listed };
}

const drop = (p, tree) => dropFolder({ root: p.main, config: {} }, p.main, tree);

/** A program whose working folder is `dir`; the returned function ends it */
async function working(t, dir) {
  const child = spawn(process.execPath, ["-e", "process.stdin.resume(); console.log('ready')"], { cwd: dir, windowsHide: true });
  const ended = once(child, "exit");
  t.after(async () => { if (child.exitCode === null) { child.kill(); await ended; } });
  await once(child.stdout, "data");
  return async () => { child.stdin.end(); await ended; };
}

test("leaves a folder a program works in whole, linked and registered", windows, async (t) => {
  const { p, tree, listed } = setup(t);
  fs.mkdirSync(path.join(tree, "handoff"));
  fs.writeFileSync(path.join(tree, "handoff", "a.md"), "a");
  const end = await working(t, tree);

  assert.throws(() => drop(p, tree), /in use/);

  for (const name of [".git", ".gitignore", "trickster.config.json", "shared"]) assert.ok(fs.existsSync(path.join(tree, name)), name);
  assert.ok(fs.existsSync(path.join(tree, "handoff", "a.md")), "the hand-off stays");
  assert.ok(listed());
  await end();
});

test("removes the folder on a second try, after its program ended", windows, async (t) => {
  const { p, tree, listed } = setup(t);
  const end = await working(t, tree);
  assert.throws(() => drop(p, tree), /in use/);
  await end();

  drop(p, tree);

  assert.ok(!fs.existsSync(tree));
  assert.ok(!listed());
});

test("names both folders and deletes nothing when the folder cannot be renamed back", LIMIT, (t) => {
  const { p, tree } = setup(t), rename = fs.renameSync;
  let aside = null;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (from === aside) throw Object.assign(new Error("held"), { code: "EPERM" });
    aside = to;
    return rename(from, to);
  });

  assert.throws(() => drop(p, tree), (error) => error.message.includes(tree) && error.message.includes(aside));

  assert.ok(fs.existsSync(path.join(aside, "trickster.config.json")));
});

test("takes back the copy of a hand-off that cannot be deleted and does not name it as moved", LIMIT, (t) => {
  const { p, tree } = setup(t), remove = fs.rmSync;
  const folder = path.join(tree, "handoff"), held = path.join(folder, "b.md");
  fs.mkdirSync(folder);
  fs.writeFileSync(path.join(folder, "a.md"), "a");
  fs.writeFileSync(held, "b");
  t.mock.method(fs, "rmSync", (file, options) => {
    if (file === held) throw Object.assign(new Error("held"), { code: "EPERM" });
    return remove(file, options);
  });

  assert.throws(() => takeHandoffs(p.main, tree, ["handoff"], "kept"), (error) => error.moved.length === 1 && /a\.md/.test(error.moved[0]));

  assert.deepEqual(fs.readdirSync(path.join(p.main, "kept")), ["a.md"]);
  assert.ok(fs.existsSync(held));
});
