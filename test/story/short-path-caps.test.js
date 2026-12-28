// #973 (docs/features/reviews-and-building.md, value 4; journey short-path step 5): a story whose diff is short does not count in the
// in-flight caps; with shortLines 0 or in the night profile it counts as today. The hook is run as Claude Code runs it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { simplify, story } = require("../helpers/simplify");
const { viaCommand } = require("../helpers/verdict-command");
const { ROOT, gitIn } = require("../helpers/project");

const T = { timeout: 180000 };
const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const chore = (id, fields) => story(id, { kind: "chore", ...fields });

/** two stories in flight, the cap full with them, each branch one rule line; start() is a builder's start on story #4 */
function full(t) {
  const p = simplify(t, { stories: { caps: { inFlight: 2 } }, work: { profiles: { night: { stories: 2 } } } });
  const branches = {};
  for (const name of ["feature/a", "feature/b"]) {
    p.git("checkout", "-q", "-b", name, "main");
    fs.mkdirSync(path.join(p.main, "rules"), { recursive: true });
    fs.writeFileSync(path.join(p.main, "rules", `${name.slice(-1)}.md`), "one rule\n");
    p.git("add", "--", "rules"); p.git("commit", "-qm", "a rule");
    branches[name] = { head: gitIn(p.main, "rev-parse", "HEAD").trim(), ahead: 1 };
    p.git("checkout", "-q", "main");
  }
  p.seed([chore(2, { agent: "builder", link: { pr: null, branch: "feature/a" } }), chore(3, { agent: "builder", link: { pr: null, branch: "feature/b" } }), chore(4, { link: null })]);
  p.view({ branches });
  p.start = () => {
    const input = viaCommand(p, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:builder", prompt: "Job card on story #4, branch feature/x. Read it with: trickster story card show 4" } });
    return spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main } });
  };
  p.held = () => { const done = p.start(); assert.equal(done.status, 2, done.stdout + done.stderr); assert.match(done.stderr, /2\/2 in flight \(#2, #3/); };
  return p;
}

test("short stories leave a full cap free", T, (t) => {
  const done = full(t).start();
  assert.equal(done.status, 0, done.stdout + done.stderr);
});

test("with shortLines 0 the same stories hold the start", T, (t) => {
  const p = full(t);
  const file = path.join(p.main, "trickster.config.json"), config = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...config, work: { profiles: { normal: { shortLines: 0 } } } }, null, 2));
  p.git("add", "--", "trickster.config.json"); p.git("commit", "-qm", "short path off");
  const { validateConfig } = require("../../scripts/lib/config");
  assert.deepEqual(validateConfig(JSON.parse(fs.readFileSync(file, "utf8"))), [], "shortLines is a knob of the config");
  p.held();
});

test("in the night profile the same stories hold the start", T, (t) => {
  const p = full(t);
  assert.equal(p.start().status, 0, "fixture: by day the start is free");
  p.git("config", "--local", "trickster.work", "night");
  p.held();
});
