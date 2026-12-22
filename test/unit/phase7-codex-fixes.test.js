// Story #72: codex run without a local story branch, orphans left by a timed-out job, CRLF on collect. Fake codex only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, bareRemote, killIfOurs } = require("../helpers/project");
const { put, read } = require("../helpers/lanes");
const { fixture } = require("../helpers/codex");

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };
const BRANCH = "feature/a-1-value";

test("run without a local story branch starts from origin/<base> and creates the branch in the clone", (t) => {
  const p = fixture(t, true, "dirty");
  bareRemote(p);
  const base = p.git("rev-parse", "origin/main").trim();
  p.git("branch", "-D", BRANCH);
  const ran = p.run(["run", "1"]); assert.equal(ran.status, 0, ran.stderr);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  assert.equal(job.state, "done"); assert.equal(job.base, base); assert.equal(job.branch, BRANCH);
  assert.equal(gitIn(job.worktree, "branch", "--show-current").trim(), BRANCH);
});

test("a timed-out job leaves no process of its clone alive, even a detached grandchild of an exited child", { skip: process.env.TRICKSTER_TEST_NO_TASKKILL === "1" && "sandbox denies taskkill: run on an unrestricted Windows host" }, async (t) => {
  let p; let orphan = 0;
  // before fixture(): t.after runs in order, so the project folder is still there for the sweep
  t.after(() => { if (!p) return; orphan ||= Number(fs.existsSync(pidFile) && fs.readFileSync(pidFile, "utf8")); killIfOurs([orphan], p.dir); });
  p = fixture(t);
  const pidFile = path.join(p.dir, "orphan.pid");
  // the intermediate starts a detached grandchild in the clone (the cwd) and exits: no tree walk finds the grandchild
  const middle = "const c = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' }); require('node:fs').writeFileSync(process.argv[1], String(c.pid)); c.unref();";
  put(p.bin, "codex", `#!/usr/bin/env node\nrequire('node:child_process').spawnSync(process.execPath, ['-e', ${JSON.stringify(middle)}, ${JSON.stringify(pidFile)}], { stdio: 'ignore' });\nsetInterval(() => {}, 1000);\n`);
  fs.chmodSync(path.join(p.bin, "codex"), 0o755);
  const out = p.run(["run", "1", "--timeout-minutes", "0.1"]);
  assert.equal(out.status, 1); assert.match(out.stderr, /timeout/);
  orphan = Number(fs.readFileSync(pidFile, "utf8"));
  assert.ok(orphan > 0);
  for (let i = 0; i < 300 && alive(orphan); i++) await new Promise((resolve) => setTimeout(resolve, 100)); // up to 30 s: ends once gone (#64)
  assert.equal(alive(orphan), false, `the orphan ${orphan} still runs after the timeout; run said: ${out.stderr}`);
});

test("collect commits LF when the job rewrote an LF file with CRLF under core.autocrlf=true: the diff is the one changed line", (t) => {
  const p = fixture(t, true, "dirty");
  const lines = (three) => ["one", "two", three, "four", "five"].join("\n") + "\n";
  put(p.main, "lines.txt", lines("three"));
  p.git("add", "-A"); p.git("commit", "-qm", "lines"); p.git("branch", "-f", BRANCH, "HEAD");
  p.git("config", "core.autocrlf", "true"); // the source clone, as a Windows user has it
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  put(job.worktree, "lines.txt", lines("THREE").replace(/\n/g, "\r\n")); // the whole file comes back with CRLF
  const collected = p.run(["collect", "1", "--yes"], 120000); assert.equal(collected.status, 0, collected.stderr);
  const done = read(path.join(p.store.dir, "codex/1.json"));
  const diff = gitIn(job.worktree, "-c", "core.autocrlf=false", "diff", "--numstat", done.base, done.head, "--", "lines.txt").trim();
  assert.equal(diff, "1\t1\tlines.txt");
  assert.ok(!gitIn(job.worktree, "-c", "core.autocrlf=false", "show", `${done.head}:lines.txt`).includes("\r"));
});

test("collect keeps the exact bytes of a changed binary file (a NUL byte), even with a 0D0A in its new bytes", (t) => {
  const p = fixture(t, true, "dirty");
  put(p.main, "blob.bin", Buffer.from([0x00, 0x01, 0x02, 0x41, 0x0a, 0x42]));
  p.git("add", "-A"); p.git("commit", "-qm", "blob"); p.git("branch", "-f", BRANCH, "HEAD");
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  const bytes = Buffer.from([0x00, 0x03, 0x0d, 0x0a, 0x41, 0x0d, 0x0a, 0x42]);
  put(job.worktree, "blob.bin", bytes);
  const collected = p.run(["collect", "1", "--yes"], 120000); assert.equal(collected.status, 0, collected.stderr);
  const done = read(path.join(p.store.dir, "codex/1.json"));
  const out = require("node:child_process").execFileSync("git", ["-c", "core.autocrlf=false", "show", `${done.head}:blob.bin`], { cwd: job.worktree });
  assert.deepEqual(out, bytes);
});
