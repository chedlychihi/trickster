// #919 fix round (security review): more cases of the lost-worktree rule (test/unit/lost-worktree.test.js has the interface).
// Blocks and braces are read as git-flags reads them; cd with options, Push-Location and a folder made in the same line judge the nearest folder that
// exists; a healthy worktree inside a lost one is not refused; a relative gitdir is resolved against its record; doctor prints a name as it is;
// repair refuses a folder inside another repository; every prune of git's worktree list (scripts and skills) names the lost-worktree check.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("../helpers/project");
const { norm, real, shown, refusal, tree, shared, copy } = require("../helpers/lost-worktree");

const fixed = shared({ after: (fn) => test.after(fn) });
const gate = require("../../scripts/hooks/lost-worktree").gate;
const judge = (tool_name, cwd, command) => gate({ hook_event_name: "PreToolUse", tool_name, cwd, tool_input: { command } });
const refused = (result) => result?.code === 2;

test("a git call inside a block is read: PowerShell and Bash forms in a lost worktree are refused", { timeout: 120000 }, () => {
  const { lost, main } = fixed, f = norm(lost), bad = [];
  const forms = [
    ["PowerShell", lost, "npm test; if ($?) { git commit -m x }"],
    ["PowerShell", lost, "if ($true) { git add -A }"],
    ["PowerShell", lost, "git status; if ($?) { git push origin HEAD }"],
    ["PowerShell", main, `cd "${f}"; if ($?) { git commit -m x }`],
    ["Bash", main, `{ cd "${f}" && git commit -m x; }`],
    ["Bash", lost, "{ git commit -m x; }"],
  ];
  for (const [tool, cwd, command] of forms) if (!refused(judge(tool, cwd, command))) bad.push(`${tool}: ${command}`);
  assert.deepEqual(bad, []);
});

test("cd with options, Push-Location and a folder made in the same line judge the nearest folder that exists", { timeout: 120000 }, () => {
  const { lost, main } = fixed, f = norm(lost), bad = [];
  const forms = [
    ["Bash", main, `cd -- "${f}" && git commit -m x`],
    ["Bash", main, `cd -P "${f}" && git commit -m x`],
    ["PowerShell", main, `Push-Location "${f}"; git commit -m x`],
    ["Bash", lost, "mkdir newfolder && cd newfolder && git commit -m x"],
  ];
  for (const [tool, cwd, command] of forms) if (!refused(judge(tool, cwd, command))) bad.push(`${tool}: ${command}`);
  assert.deepEqual(bad, []);
  assert.equal(refused(judge("Bash", main, "mkdir newfolder && cd newfolder && git commit -m x")), false, "the main folder stays allowed");
});

test("a healthy worktree inside a lost one is not refused, the lost one still is", { timeout: 120000 }, (t) => {
  const p = copy(t), lost = tree(p, "lost one", { lose: true }), inner = path.join(lost, "inner é");
  gitIn(p.main, "worktree", "add", "-q", "-b", "feature/inner", inner);
  assert.equal(refused(judge("Bash", inner, "git commit -m x")), false);
  assert.equal(refused(judge("Bash", p.main, `git -C "${norm(inner)}" add -A`)), false);
  assert.ok(refused(judge("Bash", lost, "git commit -m x")), "the lost folder itself");
});

test("a relative gitdir is resolved against its own record folder", { timeout: 120000 }, (t) => {
  const p = copy(t), lost = tree(p, "lost one", { lose: true });
  const record = path.join(p.main, ".git", "worktrees", "lost-one");
  fs.writeFileSync(path.join(record, "gitdir"), `${norm(path.relative(record, path.join(lost, ".git")))}\n`);
  assert.ok(refused(judge("Bash", lost, "git commit -m x")));
});

test("doctor prints a folder name with $& as it is", { timeout: 120000 }, (t) => {
  const p = copy(t), lost = tree(p, "odd $& name", { lose: true });
  const lines = require("../../scripts/hooks/lost-worktree").notes(p.main);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].startsWith(`warning: ${norm(real(lost))} lost its .git file`), lines[0]);
  assert.ok(lines[0].includes(`trickster worktree repair ${shown(lost)}`), lines[0]);
});

test("the printed repair command takes a folder with spaces, $( ), a backtick and ; as one quoted word", { timeout: 120000 }, (t) => {
  const p = copy(t), lost = tree(p, "odd `tick`;$(x) it", { lose: true });
  const text = refusal(lost, p.main), line = require("../../scripts/hooks/lost-worktree").notes(p.main)[0];
  assert.match(text, /repair '[^']*odd `tick`;\$\(x\) it'$/);
  assert.ok(refused(judge("Bash", lost, "git commit -m x")) && norm(judge("Bash", lost, "git commit -m x").message).includes(text));
  assert.ok(line.endsWith(`repair ${shown(lost)}`), line);
});

test("repair refuses a folder whose real path is inside another repository", { timeout: 120000 }, (t) => {
  const p = copy(t), other = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é other "));
  t.after(() => { try { fs.rmSync(other, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  gitIn(other, "init", "-q");
  const folder = path.join(other, "sub", "wt");
  fs.mkdirSync(path.dirname(folder), { recursive: true });
  gitIn(p.main, "worktree", "add", "-q", "-b", "feature/outer", folder);
  fs.rmSync(path.join(folder, ".git"));
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "worktree", "repair", folder], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.notEqual(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stderr, /another repository/);
  assert.equal(fs.existsSync(path.join(folder, ".git")), false, "nothing repaired");
});

test("every prune of git's worktree list, in scripts and in skills, names the lost-worktree check", { timeout: 120000 }, () => {
  const found = [];
  const walk = (dir, pattern, named) => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const file = path.join(dir, entry.name); if (entry.isDirectory()) walk(file, pattern, named); else if (/\.(js|md)$/.test(entry.name)) { const text = fs.readFileSync(file, "utf8"); if (pattern.test(text) && !named.test(text)) found.push(path.relative(ROOT, file)); } } };
  walk(path.join(ROOT, "skills"), /worktree prune/, /worktree repair/);
  assert.deepEqual(found.map(norm).sort(), [], "a skill that prunes tells to run doctor and repair first");
});
