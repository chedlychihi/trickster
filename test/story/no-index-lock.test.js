// #1372: a `git status` trickster runs in another folder must not take that folder's index.lock (nor rewrite its
// index): an agent's own `git add` or commit there failed with "index.lock: File exists". One test per entry point:
// the CLI (bin/trickster.js, also the dashboard and the watch) and the plugin's hooks (hooks/pinned.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, gitIn } = require("../helpers/project");
const { fire, fakeHook, setHooks, withCopy } = require("../helpers/fast-hooks");

const T = { timeout: 120000 };
delete process.env.GIT_OPTIONAL_LOCKS; // the machine's own value must not decide

/** The index of worktree `dir`, made stale: a tracked file touched without a change, so a plain status rewrites it */
function stale(dir, year) {
  const when = new Date(Date.UTC(year, 0, 1));
  fs.utimesSync(path.join(dir, "trickster.config.json"), when, when);
  const file = gitIn(dir, "rev-parse", "--path-format=absolute", "--git-path", "index").trim();
  const before = fs.readFileSync(file);
  return () => fs.readFileSync(file).equals(before);
}

test("the CLI's status of another worktree leaves its index alone, unless the user set GIT_OPTIONAL_LOCKS", T, (t) => {
  const p = project(t);
  const other = path.join(p.dir, "loose é");
  p.git("worktree", "add", "-q", "--detach", other);
  const cleanup = (env = {}) => {
    const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "cleanup", "--dry-run"],
      { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 90000, env: { ...process.env, ...env } });
    assert.match(run.stdout, /kept loose é: a file in it changed/, run.stdout + run.stderr); // its status ran
  };

  const untouched = stale(other, 2001);
  cleanup();
  assert.ok(untouched(), "cleanup rewrote the other worktree's index");

  // Codex's collect asks with a scrubbed environment: the value must pass it
  const again = stale(other, 2002);
  process.env.GIT_OPTIONAL_LOCKS = "0";
  t.after(() => { delete process.env.GIT_OPTIONAL_LOCKS; });
  require("../../scripts/codex/tree").git(other, ["status", "--porcelain"]);
  assert.ok(again(), "the scrubbed git rewrote the index");

  const users = stale(other, 2003);
  cleanup({ GIT_OPTIONAL_LOCKS: "1" });
  assert.ok(!users(), "the user's own value was overwritten");
});

test("a hook's status of another worktree leaves its index alone", T, (t) => {
  const p = withCopy(project(t));
  setHooks(p.main, { probe: fakeHook(`  require("../story/worktree-rule").statusOf(${JSON.stringify(p.wt)});\n  process.stderr.write("asked");`) });
  const untouched = stale(p.wt, 2001);
  const run = fire(p.main, ["probe"], { hook_event_name: "PreToolUse", tool_name: "Bash" });
  assert.match(run.stderr, /asked/, run.stdout + run.stderr); // its status ran
  assert.ok(untouched(), "the hook rewrote the other worktree's index");
});
