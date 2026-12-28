// #1283 part B (docs/features/reviews-and-building.md, value 3): which agents on the story still block a collect. Fake codex only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { put, read } = require("../helpers/lanes");
const { ROOT } = require("../helpers/project");
const { BRANCH, doneJob } = require("../helpers/codex-moved");

const T = { timeout: 180000 };
const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
/** A builder on story #1 that started three hours ago and has shown nothing for two; `change` says what differs */
const agent = (change = {}) => ({ role: "builder", job: "#1 value", agentId: "a1", since: ago(180), doingAt: ago(120), ...change });
const listFile = (p) => path.join(p.store.dir, "agents-active.json");
function job(t, { quiet, held = false } = {}) {
  const extra = quiet === undefined ? {} : { work: { profiles: { normal: { collectQuietMinutes: quiet } } } };
  const p = doneJob(t, "dirty", () => {}, extra);
  if (held) p.git("worktree", "add", "-q", p.mine, BRANCH);
  return p;
}
const agents = (p, ...list) => put(p.store.dir, "agents-active.json", JSON.stringify(list));
const rows = (p, ...list) => put(p.store.dir, "background.json", JSON.stringify(list));
const row = (change = {}) => ({ id: "bg1", command: "npm test", since: ago(100), agentId: "a1", ...change });

/** refused before any lane ran: role, job and minutes quiet named, nothing moved */
function blocked(p, minutes) {
  const marker = path.join(p.dir, "lane ran é.txt");
  put(p.job().worktree, "test/value.test.js", `require('node:fs').appendFileSync(${JSON.stringify(marker)}, 'ran\\n');\nrequire('node:assert/strict').equal(require('../value'), 42);\n`);
  const tip = p.tip(), record = fs.readFileSync(p.file, "utf8"), run = p.collect();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /builder.*#1 value/);
  assert.match(run.stderr, new RegExp(`\\b(${minutes}|${minutes + 1}|${minutes + 2}) min`));
  assert.ok(!fs.existsSync(marker), "refused before any lane");
  assert.equal(p.tip(), tip);
  assert.equal(fs.readFileSync(p.file, "utf8"), record);
}
function passed(p) {
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(p.job().state, "collected");
  assert.equal(p.tip(), p.job().head);
}

test("an agent that worked within 30 minutes blocks the collect, with no checkout holding the branch", T, (t) => {
  const p = job(t);
  agents(p, agent({ doingAt: ago(25) }));
  blocked(p, 25);
});

test("an agent that only just started blocks the collect", T, (t) => {
  const p = job(t);
  agents(p, agent({ since: ago(3), doingAt: undefined }));
  blocked(p, 3);
});

// a tool use wakes a stopped entry: the hook drops stoppedAt and sets doingAt (hooks/agents-tool.js)
test("a stopped agent that woke blocks the collect", T, (t) => {
  const p = job(t);
  agents(p, agent({ doingAt: ago(2) }));
  blocked(p, 2);
});

for (const [name, entry, minutes] of [["quiet for hours", () => ({}), 120], ["stopped longer than quietMinutes", () => ({ stoppedAt: ago(40), doingAt: ago(40) }), 40]]) {
  test(`a live background command blocks the collect though its agent is ${name}`, T, (t) => {
    const p = job(t);
    agents(p, agent(entry()));
    rows(p, row());
    blocked(p, minutes);
  });
}

test("quiet, stopped, handed-over, cloud and other-story agents do not block, also with a checkout holding the branch", T, (t) => {
  const p = job(t, { held: true });
  agents(p, agent({ doingAt: ago(35) }),
    agent({ agentId: "a2", since: ago(5), doingAt: ago(1), stoppedAt: ago(1) }),
    agent({ agentId: "a3", doingAt: ago(1), handed: true }),
    agent({ agentId: "a4", doingAt: ago(1), cloud: true }),
    agent({ agentId: "a5", doingAt: ago(1), job: "#11 other" }));
  rows(p, row({ agentId: "another" }), row({ id: "bg2", since: ago(150) })); // another agent's, and an expired one of a1
  passed(p);
});

test("collectQuietMinutes of the profile shortens the quiet time", T, (t) => {
  const p = job(t, { quiet: 5 });
  agents(p, agent({ doingAt: ago(10) }));
  passed(p);
});

test("collectQuietMinutes of the profile lengthens the quiet time", T, (t) => {
  const p = job(t, { quiet: 60 });
  agents(p, agent({ doingAt: ago(45) }));
  blocked(p, 45);
});

test("an agent that appears while the lanes run keeps the branch where it was", T, (t) => {
  const p = job(t);
  const text = JSON.stringify([agent({ doingAt: new Date().toISOString() })]);
  put(p.job().worktree, "test/value.test.js", `require('node:fs').writeFileSync(${JSON.stringify(listFile(p))}, ${JSON.stringify(text)});\nrequire('node:assert/strict').equal(require('../value'), 42);\n`);
  const tip = p.tip(), run = p.collect();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /builder.*#1 value/);
  assert.equal(p.tip(), tip);
  assert.notEqual(p.job().state, "collected");
});

/** the real SubagentStart hook of a message that wakes agent a1 */
function wake(p) {
  const input = { session_id: "s1", agent_id: "a1", agent_type: "trickster:builder", hook_event_name: "SubagentStart", cwd: p.main };
  const run = spawnSync(process.execPath, [path.join(ROOT, "scripts/hooks/agents-status.js")], { cwd: p.main, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, input: JSON.stringify(input), encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(run.status, 0, run.stderr);
}
for (const [name, change] of [["stopped", { stoppedAt: ago(120) }], ["quiet, never marked stopped", {}]]) {
  test(`an agent ${name} that was woken a minute ago with no tool call yet blocks the collect`, T, (t) => {
    const p = job(t);
    agents(p, agent({ doing: "Edit: value.js", ...change }));
    wake(p);
    assert.equal(read(listFile(p))[0].doing, undefined, "its old tool does not show as just used");
    blocked(p, 0);
  });
}
