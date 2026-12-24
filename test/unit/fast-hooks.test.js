// Rules of #825 (docs/specs/fast-hooks.md, values 2 and 10): the git folder is read from disk and equals git's answer;
// story-state answers only for the shell tools.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, gitIn } = require("../helpers/project");

const LIB = path.join(ROOT, "scripts", "lib", "main-checkout.js");
// gitCommonDir in a fresh process that counts what it starts
const PROBE = `const cp = require("node:child_process"); let started = 0;
for (const name of ["spawnSync", "execFileSync", "execSync"]) { const real = cp[name]; cp[name] = function () { started += 1; return real.apply(this, arguments); }; }
const answer = require(process.argv[1]).gitCommonDir(process.argv[2]).trim();
process.stdout.write(JSON.stringify({ answer, started }));`;
const probe = (dir, env = {}) => {
  const run = spawnSync(process.execPath, ["-e", PROBE, LIB, dir], { encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, ...env } });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
};
const real = (dir) => fs.realpathSync.native(dir);

test("the git folder of a main checkout, a worktree and a submodule is git's, without starting git; GIT_DIR asks git", { timeout: 120000 }, (t) => {
  const p = project(t);
  gitIn(p.main, "-c", "protocol.file.allow=always", "submodule", "add", "-q", p.main, "sub");
  for (const [label, dir] of [["main", p.main], ["worktree", p.wt], ["submodule", path.join(p.main, "sub")]]) {
    const gits = gitIn(dir, "rev-parse", "--path-format=absolute", "--git-common-dir").trim();
    const { answer, started } = probe(dir);
    assert.equal(real(answer), real(gits), label);
    assert.equal(started, 0, `${label}: no git`);
  }
  const elsewhere = path.join(p.dir, "bare.git");
  gitIn(p.dir, "init", "-q", "--bare", elsewhere);
  const asked = probe(p.main, { GIT_DIR: elsewhere });
  assert.equal(real(asked.answer), real(elsewhere));
  assert.equal(asked.started, 1, "git is asked");
});

test("the joined answer keeps a hook's ask and new input beside another hook's context (#1317)", { timeout: 120000 }, () => {
  const { absorb, join } = require("../../hooks/stub-parts");
  const updatedInput = { command: "trickster work light", description: "Change it?" };
  const ask = absorb({ code: 0 }, JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", updatedInput } }));
  const text = JSON.stringify(join([absorb({ code: 0 }, "a trap's words"), ask]));
  assert.ok(text.includes("a trap's words"), "the context stays");
  assert.ok(text.includes('"ask"'), "the ask is carried");
  assert.ok(text.includes(JSON.stringify(updatedInput)), "the new input is carried");
});

test("story-state says nothing for another tool than Bash and PowerShell", { timeout: 120000 }, () => {
  for (const tool_name of ["Monitor", "Read"]) {
    const run = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "story-state.js")], { encoding: "utf8", windowsHide: true, timeout: 60000,
      input: JSON.stringify({ hook_event_name: "PostToolUse", tool_name, tool_input: { command: "gh pr create" } }) });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout, "", tool_name);
  }
});
