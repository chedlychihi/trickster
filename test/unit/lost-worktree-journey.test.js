// #919 (docs/specs/own-cleanup.md, value 6; journey lost-worktree): a worktree inside the project loses its `.git` file, a commit there is refused,
// one command repairs it and the work is still there. The rule itself (every spelling, every word): test/unit/lost-worktree.test.js, which also lists the
// interface of scripts/hooks/lost-worktree.js and of the gate's refusal. More interface chosen by these tests:
//   - `trickster worktree repair <folder>` (scripts/story/worktrees.js, called from bin/trickster.js's "worktree"): only for a folder git lists as a
//     worktree of this repository (else exit not 0, nothing changed); runs `git worktree repair <folder>` from the main folder; prints the folder, the
//     branch and each changed or untracked file (their names, in any wording); a folder that needs no repair prints a line with `needs no repair`, exit 0,
//     changes nothing. Run from the main folder.
//   - `trickster doctor` prints a line for each such folder: it holds the folder (real name, forward slashes), `lost its .git file` and
//     `trickster worktree repair <folder>`; a project without one prints none.
//   - The hook (scripts/hooks/shell-gates.js as a process) looks at no file of the project and starts no program for a command with no guarded git
//     word (add commit checkout switch reset restore merge rebase stash clean push), and starts no program at all for one with.
//   - `git worktree prune` is never run by trickster before the check: scripts/lanes/base-worktree.js (withBase) leaves a lost worktree listed, and every
//     file under scripts/ that runs `"worktree", "prune"` also names lost-worktree.
// Temp projects only; the real rtk, gh and codex never run.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("../helpers/project");
const { norm, real, shown, refusal, tree, lostWithWork, copy } = require("../helpers/lost-worktree");
const { runGates, GATES } = require("../../scripts/hooks/shell-gates");
const { clock } = require("../../scripts/hooks/git-flags-parse");

const CLI = path.join(ROOT, "bin", "trickster.js");
const HOOK = path.join(ROOT, "scripts", "hooks", "shell-gates.js");
const trickster = (cwd, args) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 60000 });
const say = (run) => `status ${run.status}\nstdout: ${run.stdout}\nstderr: ${run.stderr}`;
const gates = (tool_name, cwd, command) => { let err = ""; clock.start = performance.now(); /* each real hook is a new process */ const code = runGates({ hook_event_name: "PreToolUse", tool_name, cwd, tool_input: { command } }, GATES, { err: (text) => { err += text; }, out() {} }); return { code, err: norm(err) }; };
const worktrees = (p) => gitIn(p.main, "worktree", "list", "--porcelain");

test("a lost worktree: commit refused in the folder, with cd and with -C; doctor names it; repair brings the branch and the work back (journey 1)", { timeout: 120000 }, (t) => {
  const p = copy(t), folder = lostWithWork(p), text = refusal(folder, p.main);
  assert.ok(GATES.some((gate) => gate.name === "lost-worktree"), "the shell gates list the gate");
  for (const [tool, cwd, command] of [["Bash", folder, "git commit -m x"], ["PowerShell", p.main, `cd "${norm(folder)}" && git add -A`], ["Bash", p.main, `git -C "${norm(folder)}" push origin HEAD`]]) {
    const run = gates(tool, cwd, command);
    assert.equal(run.code, 2, `${tool}: ${command}`);
    assert.ok(run.err.includes(text), run.err);
  }
  const doctor = trickster(p.main, ["doctor"]);
  const line = norm(doctor.stdout).split(/\r?\n/).find((one) => one.includes(norm(real(folder))));
  assert.ok(line, `doctor names the folder: ${say(doctor)}`);
  assert.match(line, /lost its \.git file/);
  assert.ok(line.includes(`trickster worktree repair ${shown(folder)}`), line);
  const repair = trickster(p.main, ["worktree", "repair", folder]);
  assert.equal(repair.status, 0, say(repair));
  assert.ok(fs.statSync(path.join(folder, ".git")).isFile(), "the .git file is back");
  assert.equal(gitIn(folder, "branch", "--show-current").trim(), "feature/lost-one");
  assert.equal(fs.readFileSync(path.join(folder, "kept.txt"), "utf8"), "changed é\n");
  assert.equal(gitIn(folder, "-c", "core.quotepath=false", "status", "--porcelain").trimEnd().split(/\r?\n/).sort().join("|"), ' M kept.txt|?? "new é.txt"');
  assert.equal(gates("Bash", folder, "git commit -m x").code, 0, "the commit is allowed again");
  assert.equal(trickster(p.main, ["doctor"]).stdout.includes("lost its .git file"), false, "doctor names nothing now");
});

test("repair prints the branch and the changed and untracked files it finds", { timeout: 120000 }, (t) => {
  const p = copy(t), folder = lostWithWork(p);
  const run = trickster(p.main, ["worktree", "repair", folder]);
  assert.equal(run.status, 0, say(run));
  for (const name of ["feature/lost-one", "kept.txt", "new é.txt"]) assert.ok(run.stdout.includes(name), `${name} in: ${run.stdout}`);
});

test("repair refuses a folder git does not list and changes nothing", { timeout: 120000 }, (t) => {
  const p = copy(t), other = path.join(p.main, "plain é"), before = worktrees(p);
  fs.mkdirSync(other);
  fs.writeFileSync(path.join(other, "f.txt"), "x\n");
  const run = trickster(p.main, ["worktree", "repair", other]);
  assert.notEqual(run.status, 0, say(run));
  assert.doesNotMatch(run.stderr, /usage:/, "the command exists and judges the folder");
  assert.match(run.stderr, /worktree/i, "the refusal says why");
  assert.equal(worktrees(p), before);
  assert.deepEqual(fs.readdirSync(other), ["f.txt"], "no .git made in a folder git does not list");
  assert.notEqual(trickster(p.main, ["worktree", "repair", path.join(p.dir, "nowhere é")]).status, 0, "a missing folder too");
});

test("repair changes nothing in a healthy worktree and says so", { timeout: 120000 }, (t) => {
  const p = copy(t), folder = tree(p, "healthy one"), file = path.join(folder, ".git");
  const before = [worktrees(p), fs.readFileSync(file, "utf8"), fs.readFileSync(path.join(p.main, ".git", "worktrees", "healthy-one", "gitdir"), "utf8")];
  const run = trickster(p.main, ["worktree", "repair", folder]);
  assert.equal(run.status, 0, say(run));
  assert.match(run.stdout, /needs no repair/);
  assert.deepEqual([worktrees(p), fs.readFileSync(file, "utf8"), fs.readFileSync(path.join(p.main, ".git", "worktrees", "healthy-one", "gitdir"), "utf8")], before);
});

test("doctor names no folder in a project whose worktrees are all fine", { timeout: 120000 }, (t) => {
  const p = copy(t);
  tree(p, "healthy one");
  const run = trickster(p.main, ["doctor"]);
  assert.ok(run.stdout.includes("project:"), `doctor ran: ${say(run)}`);
  assert.equal(run.stdout.includes("lost its .git file"), false);
});

/** the hook as the real process, with a preload that logs each file call on a path inside the project and each program start */
function hookRun(p, command, cwd) {
  const log = path.join(p.dir, "calls.log"), preload = path.join(p.dir, "count calls é.js");
  fs.writeFileSync(log, "");
  fs.writeFileSync(preload, `const fs = require("node:fs"), cp = require("node:child_process");
const raw = fs.appendFileSync.bind(fs), mark = process.env.LW_MARK, log = process.env.LW_LOG;
const note = (what) => { try { raw(log, what + "\\n"); } catch { /* the log is a help */ } };
for (const name of ["readFileSync", "readdirSync", "statSync", "lstatSync", "existsSync", "openSync", "accessSync", "opendirSync", "readFile", "readdir", "stat", "lstat", "open", "access", "realpathSync"]) {
  const original = fs[name];
  const wrapped = function (first, ...rest) { if (typeof first === "string" && first.replace(/\\\\/g, "/").toLowerCase().includes(mark)) note("fs " + name + " " + first); return original.call(this, first, ...rest); };
  if (name === "realpathSync") wrapped.native = function (first, ...rest) { if (typeof first === "string" && first.replace(/\\\\/g, "/").toLowerCase().includes(mark)) note("fs realpath.native " + first); return original.native.call(this, first, ...rest); };
  fs[name] = wrapped;
}
for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) {
  const original = cp[name];
  cp[name] = function (...args) { note("start " + name + " " + String(args[0])); return original.apply(this, args); };
}
`);
  const run = spawnSync(process.execPath, ["--require", preload, HOOK], { cwd: p.dir, encoding: "utf8", windowsHide: true, timeout: 60000,
    input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", cwd, tool_input: { command } }), env: { ...process.env, LW_LOG: log, LW_MARK: norm(real(p.dir)).toLowerCase() } });
  const calls = fs.readFileSync(log, "utf8").split(/\r?\n/).filter(Boolean);
  return { run, reads: calls.filter((line) => line.startsWith("fs ")), starts: calls.filter((line) => line.startsWith("start ")) };
}

test("a guarded git word in a lost worktree is refused by the hook itself, which reads files and starts no program", { timeout: 120000 }, (t) => {
  const p = copy(t), folder = lostWithWork(p), seen = hookRun(p, "git commit -m x", folder);
  assert.equal(seen.run.status, 2, say(seen.run));
  assert.ok(norm(seen.run.stderr).includes(refusal(folder, p.main)), seen.run.stderr);
  assert.ok(seen.reads.length > 0, "the probe sees the file reads of a refusal");
  assert.deepEqual(seen.starts, []);
});

test("a command without a guarded git word looks at no file of the project and starts no program, in a lost worktree too", { timeout: 120000 }, (t) => {
  const p = copy(t), folder = lostWithWork(p);
  assert.ok(hookRun(p, "git commit -m x", folder).reads.length > 0, "the probe works: a guarded word does look");
  assert.equal(hookRun(p, "npm test", folder).run.status, 0, "a whole run passes without GitHub checks (#1208 value 7 reads to know it)");
  const seen = [];
  for (const command of ["ls -la", "git status", "git log --oneline -3", "git diff", "npm run lint", "echo commit"]) {
    const one = hookRun(p, command, folder);
    seen.push({ command, status: one.run.status, reads: one.reads, starts: one.starts });
  }
  assert.deepEqual(seen.map((one) => [one.command, one.status, one.reads, one.starts]), seen.map((one) => [one.command, 0, [], []]));
});

test("withBase leaves a lost worktree listed: no git worktree prune forgets it before the check", { timeout: 120000 }, async (t) => {
  const p = copy(t), folder = lostWithWork(p), id = path.join(p.main, ".git", "worktrees", "lost-one");
  const { withBase } = require("../../scripts/lanes/base-worktree");
  await withBase({ root: p.main, config: { devEnv: { linkDirs: [] } } }, "main", async () => {}, { commit: "HEAD" });
  assert.ok(fs.existsSync(id), "git's record of the worktree is still there");
  assert.ok(norm(worktrees(p)).includes(norm(real(folder))), "git still lists the folder");
});

test("every file under scripts that runs git worktree prune also names lost-worktree", { timeout: 120000 }, () => {
  const found = [];
  const walk = (dir) => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const file = path.join(dir, entry.name); if (entry.isDirectory()) walk(file); else if (/\.js$/.test(entry.name)) { const text = fs.readFileSync(file, "utf8"); if (/"worktree",\s*"prune"/.test(text) && !/lost-worktree/.test(text)) found.push(path.relative(ROOT, file)); } } };
  walk(path.join(ROOT, "scripts"));
  assert.deepEqual(found.map(norm).sort(), [], "each of these prunes without asking the lost-worktree question first");
});
