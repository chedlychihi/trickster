// Switch part D, values 3 and 5 (#378; docs/specs/switch-part-d.md): Away stops at its end time (nothing new builds, the
// owner's next prompt says the summary waited) and Away ends only when the user is really back.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("./helpers/project");

const hookFile = (name) => path.join(ROOT, "scripts", "hooks", `${name}.js`);
const owned = (t) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) });
const run = (name, p, input) => spawnSync(process.execPath, [hookFile(name)], { cwd: p.main, input: JSON.stringify({ cwd: p.main, ...input }), encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main }, timeout: 30000 });
const get = (p, key) => { const r = spawnSync("git", ["config", "--local", "--get", key], { cwd: p.main, encoding: "utf8", windowsHide: true }); return r.status === 0 ? r.stdout.trim() : null; };
const set = (p, key, value) => p.git("config", "--local", key, value);
const goAway = (p, until) => { set(p, "trickster.mode", "away"); set(p, "trickster.awayUntil", until.toISOString()); };
const start = (p, role) => run("agents-status", p, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: role, description: "x", prompt: "do x" } });
const prompt = (p, text) => run("guided-collab", p, { hook_event_name: "UserPromptSubmit", prompt: text });
const ctx = (r) => (r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : "");
const hoursAgo = (n) => new Date(Date.now() - n * 3600e3).toISOString();

test("past awayUntil: awayEndedAt is recorded once, Away ends, a builder, test-writer and codex start are refused", (t) => {
  const p = owned(t);
  goAway(p, new Date(Date.now() - 1000));
  const { loadConfig } = require(path.join(ROOT, "scripts", "lib", "config"));
  const mode = require(path.join(ROOT, "scripts", "lib", "workflow-mode"));
  assert.equal(mode.currentMode(p.main, loadConfig(p.main)), "Normal");
  const first = get(p, "trickster.awayEndedAt");
  assert.ok(Number.isFinite(Date.parse(first)), "recorded");
  mode.currentMode(p.main, loadConfig(p.main));
  assert.equal(get(p, "trickster.awayEndedAt"), first, "kept, not rewritten");
  for (const role of ["builder", "test-writer", "codex"]) {
    const r = start(p, role);
    assert.equal(r.status, 2, role);
    assert.match(r.stderr, /Away's time is up: nothing new starts until the owner is back/);
  }
  assert.equal(start(p, "card-reviewer").status, 0, "a reviewer still starts");
});

test("a running agent's stop still works while awayEndedAt is set (it finishes its step and commits)", (t) => {
  const p = owned(t);
  set(p, "trickster.awayEndedAt", hoursAgo(0.1));
  assert.equal(run("agents-status", p, { hook_event_name: "SubagentStop", agent_type: "builder", agent_id: "a1", last_assistant_message: "DONE: built" }).status, 0);
});

test("awayEndedAt that is garbage, in the future or 48 h old blocks nothing", (t) => {
  const p = owned(t);
  for (const value of ["x", "9999-12-31T00:00:00Z", hoursAgo(48)]) { set(p, "trickster.awayEndedAt", value); assert.equal(start(p, "test-writer").status, 0, value); }
});

test("the user's next prompt (even a quick answer) clears awayEndedAt and says the summary waited; a not-the-user frame does not", (t) => {
  const p = owned(t);
  set(p, "trickster.awayEndedAt", hoursAgo(0.5));
  assert.equal(ctx(prompt(p, "Another Claude session sent a message: hi")), "");
  assert.ok(get(p, "trickster.awayEndedAt"), "a frame leaves it");
  assert.match(ctx(prompt(p, "ok")), /Away ended at .*the summary waited for you/);
  assert.equal(get(p, "trickster.awayEndedAt"), null);
});

test("setMode clears awayEndedAt", (t) => {
  const p = owned(t);
  set(p, "trickster.awayEndedAt", hoursAgo(0.5));
  require(path.join(ROOT, "scripts", "lib", "workflow-mode")).setMode(p.main, "Normal");
  assert.equal(get(p, "trickster.awayEndedAt"), null);
});

test("fact-guard refuses a subagent naming awayEndedAt", (t) => {
  const p = owned(t);
  const r = run("fact-guard", p, { hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: "a1", agent_type: "builder", tool_input: { command: "git config --local --unset trickster.awayEndedAt" } });
  assert.equal(r.status, 2, r.stderr);
});

// --- value 5: only a real return ends Away --------------------------------------------------------------------

const KEEP = ["yes", "ok", "1", "the second one", "go ahead", "what is left?", "how long will it take?", "which story is next", "no"];
const END = ["I'm back", "im back", "back", "BACK", "back now", "back at my desk", "please add a dark mode", "fix the login bug", "kindly add a search box?",
  "what is it?\nAlso fix the cart", "what? " + "word ".repeat(100), "see https://example.com", "```js\nx\n```", "x ".repeat(30), "", "Update the readme and push it"];

test("stillAway: quick answers and questions keep Away, a return or a request ends it (any doubt ends it)", () => {
  const { stillAway } = require(path.join(ROOT, "scripts", "lib", "away-back"));
  for (const text of KEEP) assert.equal(stillAway(text, { workRequest: false }), true, text);
  for (const text of END) assert.equal(stillAway(text, { workRequest: false }), false, JSON.stringify(text.slice(0, 40)));
  assert.equal(stillAway("what next?", { workRequest: true }), false, "a work request ends it");
  assert.equal(stillAway({ not: "a string" }, {}), false, "no throw, ends");
  const t0 = Date.now();
  assert.equal(stillAway("a".repeat(10e6), {}), false);
  assert.ok(Date.now() - t0 < 1000, "bounded time");
});

test("the hook: a quick answer keeps Away and awayUntil; 'I'm back' and a work request end it", (t) => {
  const p = owned(t);
  const until = new Date(Date.now() + 3600e3);
  goAway(p, until);
  assert.doesNotMatch(ctx(prompt(p, "yes")), /Away ended/);
  assert.doesNotMatch(ctx(prompt(p, "what is left?")), /Away ended/);
  assert.equal(get(p, "trickster.mode"), "away");
  assert.equal(get(p, "trickster.awayUntil"), until.toISOString());
  assert.match(ctx(prompt(p, "I'm back")), /Away ended/);
  assert.equal(get(p, "trickster.mode"), null);
  goAway(p, until);
  assert.match(ctx(prompt(p, "please add a search feature to the cart")), /Away ended/);
  goAway(p, until);
  assert.equal(ctx(prompt(p, "Another Claude session sent a message: hi")), "");
  assert.equal(get(p, "trickster.mode"), "away");
});
