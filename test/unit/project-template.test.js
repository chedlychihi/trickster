// Story #711 (docs/specs/fixture-once-per-file.md, values 1-5): a git fixture is built once per file as a template and
// each test takes a private copy of it. Each test below builds its own small template, so the file proves the helper.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const helpers = require("../helpers/project");

const template = (t, options) => {
  assert.equal(typeof helpers.projectTemplate, "function", "projectTemplate is missing in test/helpers/project.js (spec value 1)");
  const tpl = helpers.projectTemplate(options);
  t.after(() => { try { tpl.dispose(); } catch { /* left in temp */ } });
  return tpl;
};

test("builds its template once however many copies are taken", { timeout: 120000 }, (t) => {
  const tpl = template(t);
  const copies = [tpl.copy(t), tpl.copy(t), tpl.copy(t)];
  assert.equal(tpl.builds, 1);
  for (const copy of copies) assert.equal(copy.git("rev-list", "--count", "main").trim(), "1");
});

test("gives every copy its own folders, spaces and non-ASCII letters, main branch and worktree feature/x", { timeout: 120000 }, (t) => {
  const tpl = template(t);
  const [a, b] = [tpl.copy(t), tpl.copy(t)];
  assert.notEqual(fs.realpathSync.native(a.dir), fs.realpathSync.native(b.dir));
  for (const copy of [a, b]) {
    assert.match(copy.dir, /é ü /);
    assert.match(copy.main, / /);
    assert.equal(copy.git("branch", "--show-current").trim(), "main");
    assert.equal(helpers.gitIn(copy.wt, "branch", "--show-current").trim(), "feature/x");
    assert.equal(copy.git("status", "--porcelain").trim(), "");
  }
});

test("a commit in one copy shows in no other copy and not in the template", { timeout: 120000 }, (t) => {
  const tpl = template(t);
  const [a, b] = [tpl.copy(t), tpl.copy(t)];
  fs.writeFileSync(path.join(a.main, "only-a.txt"), "a");
  a.git("add", "-A");
  a.git("commit", "-q", "-m", "only a");
  assert.equal(a.git("rev-list", "--count", "main").trim(), "2");
  assert.equal(b.git("rev-list", "--count", "main").trim(), "1");
  assert.equal(helpers.gitIn(tpl.main, "rev-list", "--count", "main").trim(), "1");
  assert.equal(fs.existsSync(path.join(b.main, "only-a.txt")), false);
});

test("mutating a copy (files, branches, config) never changes the template", { timeout: 120000 }, (t) => {
  const tpl = template(t);
  const copy = tpl.copy(t);
  fs.writeFileSync(path.join(copy.main, "trickster.config.json"), "{}");
  fs.writeFileSync(path.join(copy.wt, "new.txt"), "x");
  copy.git("branch", "other");
  copy.git("config", "user.name", "someone else");
  assert.doesNotThrow(() => tpl.check());
});

test("check names the file a test changed in the template", { timeout: 120000 }, (t) => {
  const tpl = template(t);
  tpl.copy(t);
  fs.writeFileSync(path.join(tpl.main, "stray.txt"), "a test wrote here");
  assert.throws(() => tpl.check(), /fixture template changed.*stray\.txt/s);
});

test("a template taken with a config gives each copy that config", { timeout: 120000 }, (t) => {
  const config = helpers.minimalConfig({ branches: { base: "main" } });
  const tpl = template(t, { config });
  const copy = tpl.copy(t);
  assert.equal(fs.readFileSync(path.join(copy.main, "trickster.config.json"), "utf8"), config);
});

test("dispose removes the template folder and never throws, also twice or when the folder is gone", { timeout: 120000 }, (t) => {
  const tpl = template(t);
  tpl.copy(t);
  const folder = tpl.dir;
  assert.ok(fs.existsSync(folder));
  assert.doesNotThrow(() => tpl.dispose());
  assert.equal(fs.existsSync(folder), false);
  assert.doesNotThrow(() => tpl.dispose());
});

test("a templateSet builds one template per config and hands out copies in the project shape", { timeout: 120000 }, (t) => {
  assert.equal(typeof helpers.templateSet, "function", "templateSet is missing in test/helpers/project.js");
  const set = helpers.templateSet();
  t.after(() => set.dispose());
  const other = helpers.minimalConfig({ branches: { base: "main" } });
  const [a, b, c] = [set.copy(t), set.copy(t), set.copy(t, { config: other })];
  assert.equal(set.builds, 2);
  assert.equal(fs.readFileSync(path.join(c.main, "trickster.config.json"), "utf8"), other);
  assert.notEqual(fs.readFileSync(path.join(a.main, "trickster.config.json"), "utf8"), other);
  assert.equal(helpers.gitIn(b.wt, "branch", "--show-current").trim(), "feature/x");
  assert.doesNotThrow(() => set.check());
  fs.writeFileSync(path.join(set.copy(t).main, "kept.txt"), "x"); // a copy's file never reaches a template
  assert.doesNotThrow(() => set.check());
});

test("the template and its copies never start git's background maintenance (its lock file would read as a change)", { timeout: 120000 }, (t) => {
  const tpl = template(t);
  const copy = tpl.copy(t);
  for (const cwd of [tpl.main, copy.main]) assert.equal(helpers.tryGit(cwd, "config", "--local", "maintenance.auto").stdout.trim(), "false");
});
