// #1234: the update counts every other worktree and names the first five whose .claude/settings.json lacks an ask or deny rule; it writes nothing there.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { projectTemplate, minimalConfig, DEV_CHANNEL, ROOT, gitIn } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { ASK, DENY } = require("../../scripts/install/plugin-settings");

const template = projectTemplate({ config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
const settingsFile = (dir) => path.join(dir, ".claude", "settings.json");
const put = (dir, text) => { fs.mkdirSync(path.join(dir, ".claude"), { recursive: true }); fs.writeFileSync(settingsFile(dir), text); };
const rules = (ask = ASK, deny = DENY) => JSON.stringify({ permissions: { ask, deny } });
const add = (p, name) => { const dir = path.join(p.dir, name); gitIn(p.main, "worktree", "add", "-q", "--detach", dir); return dir; };
const real = (dir) => fs.realpathSync.native(dir).replace(/\\/g, "/");
const behind = (top) => require("../../scripts/install/worktree-rules").rulesBehind(top);
const line = (...dirs) => `older rules in ${dirs.length} worktree(s), a terminal session there runs without the newest ones: ${dirs.map(real).join(", ")}; merge the base branch in`;

test("names each worktree that lacks an ask rule, a deny rule or the whole file, and writes nothing there", (t) => {
  const p = template.copy(t);
  put(p.wt, rules(ASK.slice(1)));
  const noDeny = add(p, "no deny é");
  put(noDeny, rules(ASK, DENY.slice(1)));
  const noFile = add(p, "no file");
  put(add(p, "current"), rules());
  const [found] = behind(p.main);
  assert.match(found, /^older rules in 3 worktree\(s\)/);
  for (const dir of [p.wt, noDeny, noFile]) assert.ok(found.includes(real(dir)), dir);
  assert.equal(found.includes(real(path.join(p.dir, "current"))), false);
  assert.equal(fs.readFileSync(settingsFile(p.wt), "utf8"), rules(ASK.slice(1)));
  assert.equal(fs.existsSync(path.join(noFile, ".claude")), false);
});

test("says nothing when every other worktree has all the rules", (t) => {
  const p = template.copy(t);
  put(p.wt, rules([...ASK, "Bash(own ask)"]));
  assert.deepEqual(behind(p.main), []);
});

test("run in a worktree it names the others, never the main checkout or itself", (t) => {
  const p = template.copy(t);
  const other = add(p, "other é");
  assert.deepEqual(behind(p.wt), [line(other)]);
});

test("names a worktree with a malformed settings file and skips a pruned folder, without throwing", (t) => {
  const p = template.copy(t);
  put(p.wt, "{ not json");
  fs.rmSync(add(p, "gone"), { recursive: true, force: true });
  assert.deepEqual(behind(p.main), [line(p.wt)]);
});

test("names the first five worktrees and counts the rest", (t) => {
  const p = template.copy(t);
  const all = [p.wt, ...["a", "b", "c", "d", "e", "f"].map((name) => add(p, name))];
  const [found] = behind(p.main);
  assert.match(found, /^older rules in 7 worktree\(s\).* and 2 more; merge the base branch in$/);
  assert.equal(all.filter((dir) => found.includes(`${real(dir)},`) || found.includes(`${real(dir)} and`)).length, 5);
});

test("update prints the line at its end", (t) => {
  const p = template.copy(t);
  const src = sourceRepo(t);
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src.dir], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout.trimEnd().split("\n").at(-1), line(p.wt));
  assert.equal(fs.existsSync(path.join(p.wt, ".claude")), false);
});
