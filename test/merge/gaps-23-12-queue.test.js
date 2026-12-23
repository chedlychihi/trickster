// Workflow gaps run 23-12 (#1189), Spec value 7: a queued merge that is refused tells the session that asked, once, after
// its next tool call. Real merge runs (fake gh, temp origin); the first is held in its gate while the others queue.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { templateSet, ROOT } = require("../helpers/project");
const { train, say } = require("../helpers/merge-train");
const { until, put, read } = require("../helpers/ship");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");

test("queue: a refused queued merge gives one line, once, to the session that asked, not to another; with no session id it prints as today", { timeout: 240000 }, async (t) => {
  const p = train(t, [{ files: { "A/pr1.txt": "one\n", hold: "1\n" } }, {}, {}], { template: tpls });
  const common = path.join(p.main, ".git");
  p.env.CLAUDE_CODE_SESSION_ID = "s-running";
  const first = p.start("merge", ["1"]);
  await until(() => fs.existsSync(path.join(common, "lane-held")));
  const asked = p.run("merge", ["2"], { env: { ...p.env, CLAUDE_CODE_SESSION_ID: "s-asked" } });
  const { CLAUDE_CODE_SESSION_ID, ...bare } = p.env;
  const unnamed = p.run("merge", ["3"], { env: bare });
  put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => (pr.number === 1 ? pr : { ...pr, state: "CLOSED" }))));
  fs.writeFileSync(path.join(common, "lane-release"), "");
  const ended = await first.done;
  assert.equal(asked.status, 0, say(asked));
  assert.equal(unnamed.status, 0, say(unnamed));
  const after = (session) => {
    const done = spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: { command: "git status" }, session_id: session }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main } });
    assert.equal(done.status, 0, done.stderr);
    return done.stdout ? JSON.parse(done.stdout).hookSpecificOutput.additionalContext : "";
  };
  assert.equal(after("s-running"), "", "the session that ran it is not the one that asked");
  const told = after("s-asked");
  const reason = /^PR 2 is not merged: (.+)$/.exec(told)?.[1];
  assert.ok(reason, `one line: ${JSON.stringify(told)}\n${ended.output}`);
  assert.ok(ended.output.includes(reason), `the run's own reason: ${reason}\n${ended.output}`);
  assert.equal(after("s-asked"), "", "told once");
  assert.equal(after("no-session"), "", "PR 3 queued no line");
});
