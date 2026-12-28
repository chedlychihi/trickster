// Switch part D, value 1 (#378; docs/specs/switch-part-d.md): the agent run log. A SubagentStop appends one row to
// <state>/runs.jsonl (role, story, tokens from the transcript, outcome).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");

const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const stateOf = (p) => require(path.join(ROOT, "scripts", "lib", "main-checkout")).stateDir(p.main);
const rowsOf = (p) => { try { return fs.readFileSync(path.join(stateOf(p), "runs.jsonl"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((row) => row.kind === "agent"); } catch { return []; } };
const usage = (id, input, output) => JSON.stringify({ type: "assistant", message: { id, usage: { input_tokens: input, output_tokens: output, cache_read_input_tokens: 5, cache_creation_input_tokens: 2 } } });

/** A project and a Claude config folder with one transcript (lines) under projects/ */
function setup(t, lines) {
  const p = project(t, { config: minimalConfig({ project: { name: "x" }, branches: { base: "main" } }) });
  const config = fs.mkdtempSync(path.join(os.tmpdir(), "claude cfg é "));
  t.after(() => { try { fs.rmSync(config, { recursive: true, force: true }); } catch { /* left in temp */ } });
  fs.mkdirSync(path.join(config, "projects", "p"), { recursive: true });
  const file = path.join(config, "projects", "p", "agent.jsonl");
  if (lines) fs.writeFileSync(file, lines.join("\n") + "\n");
  return { p, file, config };
}
const stop = (s, extra = {}) => spawnSync(process.execPath, [HOOK], { cwd: s.p.main, encoding: "utf8", windowsHide: true, timeout: 30000,
  env: { ...process.env, CLAUDE_PROJECT_DIR: s.p.main, CLAUDE_CONFIG_DIR: s.config },
  input: JSON.stringify({ hook_event_name: "SubagentStop", cwd: s.p.main, agent_type: "trickster:builder", agent_id: "a1", agent_transcript_path: s.file, last_assistant_message: "DONE: built it", ...extra }) });

test("a stop appends one agent row: role, outcome, tokens summed once per message id", (t) => {
  const s = setup(t, [usage("m1", 10, 4), usage("m1", 10, 6), usage("m2", 7, 3), "not json"]);
  assert.equal(stop(s).status, 0);
  const [row, ...more] = rowsOf(s.p);
  assert.equal(more.length, 0);
  assert.equal(row.role, "builder");
  assert.equal(row.outcome, "DONE");
  assert.equal(row.story, null);
  assert.deepEqual(row.tokens, { input: 17, output: 9, cacheRead: 10, cacheWrite: 4 });
  assert.ok(Number.isFinite(Date.parse(row.at)));
});

test("an unknown first word is outcome ended; a forged role is sanitised", (t) => {
  const s = setup(t, [usage("m1", 1, 1)]);
  stop(s, { last_assistant_message: "I did things", agent_type: "<script>alert(1)</script>" });
  stop(s, { last_assistant_message: "DONE_WITH_CONCERNS: x", agent_type: "../../x", agent_id: "a2" });
  const rows = rowsOf(s.p);
  assert.deepEqual(rows.map((row) => row.outcome), ["ended", "DONE_WITH_CONCERNS"]);
  assert.deepEqual(rows.map((row) => row.role), ["unknown", "unknown"]);
});

test("a missing, linked or foreign transcript gives tokens null, still a row, and never fails the hook", (t) => {
  const s = setup(t, null);
  // outside the projects folder, in the test's own temp folder (spaces, non-ASCII)
  const away = fs.mkdtempSync(path.join(os.tmpdir(), "outside é "));
  t.after(() => { try { fs.rmSync(away, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left in temp */ } });
  const outside = path.join(away, "outside.jsonl");
  fs.writeFileSync(outside, usage("m1", 1, 1) + "\n");
  // a parent link: a directory junction (no symlink rights needed on Windows)
  fs.symlinkSync(away, path.join(s.config, "projects", "linked"), "junction");
  const files = [path.join(s.config, "projects", "linked", "outside.jsonl"), path.join(s.config, "none.jsonl"), outside, path.join(s.config, "projects", "p", "note.txt")];
  // a file link only where this machine lets the test make one (Windows needs Developer Mode)
  try { fs.symlinkSync(outside, s.file); files.push(s.file); } catch (error) { if (error.code !== "EPERM") throw error; }
  fs.writeFileSync(path.join(s.config, "projects", "p", "note.txt"), usage("m1", 1, 1));
  files.push("\\\\host\\share\\x.jsonl", 7);
  for (const file of files) assert.equal(stop(s, { agent_transcript_path: file, agent_id: `i${String(file).length}` }).status, 0);
  const rows = rowsOf(s.p);
  assert.equal(rows.length, files.length);
  assert.ok(rows.every((row) => row.tokens === null), "no readable transcript: null tokens");
});

// #1247 (docs/specs/lowest-cost.md, value 1): the host's helper writes no row
test("a helper with no role, tokens or time writes no row", { timeout: 120000 }, (t) => {
  const s = setup(t, null);
  assert.equal(stop(s, { agent_type: "", agent_id: "h1", agent_transcript_path: path.join(s.config, "none.jsonl") }).status, 0);
  assert.equal(rowsOf(s.p).length, 0);
});

test("a 40 MB line is dropped and the other lines still count", (t) => {
  const s = setup(t, [JSON.stringify({ message: { id: "big", usage: { input_tokens: 1000, output_tokens: 1000 } }, pad: "x".repeat(40 * 1024 * 1024) }), usage("m2", 3, 4)]);
  assert.equal(stop(s).status, 0);
  assert.equal(rowsOf(s.p)[0].tokens.input, 3);
  assert.equal(rowsOf(s.p)[0].tokens.output, 4);
});

test("token fields: strings and negatives are not counted, huge numbers are clamped", (t) => {
  const s = setup(t, [JSON.stringify({ message: { id: "a", usage: { input_tokens: "9", output_tokens: -5 } } }), JSON.stringify({ message: { id: "b", usage: { input_tokens: 1e308, output_tokens: 2 } } })]);
  stop(s);
  const { tokens } = rowsOf(s.p)[0];
  assert.equal(tokens.output, 2);
  assert.ok(tokens.input <= 1e12 && Number.isInteger(tokens.input));
});

test("one garbage line in runs.jsonl keeps the other rows; parallel stops each write a whole row", async (t) => {
  const s = setup(t, [usage("m1", 1, 1)]);
  fs.mkdirSync(stateOf(s.p), { recursive: true });
  fs.writeFileSync(path.join(stateOf(s.p), "runs.jsonl"), `${JSON.stringify({ kind: "check", at: new Date().toISOString(), lanes: [] })}\n{garbage\n`);
  await Promise.all(Array.from({ length: 8 }, (_, i) => new Promise((resolve) => {
    const child = require("node:child_process").spawn(process.execPath, [HOOK], { cwd: s.p.main, windowsHide: true, stdio: ["pipe", "ignore", "ignore"], env: { ...process.env, CLAUDE_PROJECT_DIR: s.p.main, CLAUDE_CONFIG_DIR: s.config } });
    t.after(() => { try { child.kill(); } catch { /* ended */ } });
    child.on("close", resolve);
    child.stdin.end(JSON.stringify({ hook_event_name: "SubagentStop", cwd: s.p.main, agent_type: "builder", agent_id: `p${i}`, agent_transcript_path: s.file, last_assistant_message: "DONE" }));
  })));
  assert.equal(rowsOf(s.p).length, 8);
  assert.equal(fs.readdirSync(stateOf(s.p)).filter((name) => /runs\.jsonl\..*(corrupt|bad|aside)/i.test(name)).length, 0, "the log is never set aside for one bad line");
  assert.match(fs.readFileSync(path.join(stateOf(s.p), "runs.jsonl"), "utf8"), /"kind":"check"/);
});

test("part C: a stop keeps the report's first line, at most 200 characters, and it is checked on read", { timeout: 120000 }, (t) => {
  const s = setup(t, [usage("m1", 1, 1)]);
  stop(s, { last_assistant_message: `DONE: ${"x".repeat(300)}\nsecond line` });
  const [row] = rowsOf(s.p);
  assert.equal(typeof row.line, "string", "the row keeps `line`");
  assert.ok(row.line.startsWith("DONE: xxx") && row.line.length <= 200 && !row.line.includes("second"), row.line);
  const forged = (line, agentId) => JSON.stringify({ ...row, agentId, line });
  fs.writeFileSync(path.join(stateOf(s.p), "runs.jsonl"), `${forged("y".repeat(5000), "long")}\n${forged({ a: 1 }, "object")}\n`);
  const read = require(path.join(ROOT, "scripts", "lib", "agent-runs")).readAgentRuns(stateOf(s.p));
  assert.ok(read.every((one) => one.line === undefined || (typeof one.line === "string" && one.line.length <= 200)), "a long or foreign value never comes out as written");
});

// #1246 (docs/specs/smoother-work.md, value 2)
test("the host's helper run (role unknown, no tokens, no time) is not read as an agent run, and takes no place under the limit", { timeout: 120000 }, (t) => {
  const state = fs.mkdtempSync(path.join(os.tmpdir(), "runs é "));
  t.after(() => { try { fs.rmSync(state, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left in temp */ } });
  const tokens = { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 };
  const row = (agentId, extra) => ({ kind: "agent", role: "unknown", agentId, at: new Date().toISOString(), tokens: null, seconds: null, ...extra });
  const rows = [row("real", { role: "builder" }), row("with-tokens", { tokens }), row("with-time", { seconds: 5 }), row("helper", {})];
  fs.writeFileSync(path.join(state, "runs.jsonl"), rows.map((one) => `${JSON.stringify(one)}\n`).join(""));
  const { readAgentRuns } = require(path.join(ROOT, "scripts", "lib", "agent-runs"));
  assert.deepEqual(readAgentRuns(state).map((one) => one.agentId), ["with-time", "with-tokens", "real"]);
  assert.deepEqual(readAgentRuns(state, Date.now(), 1).map((one) => one.agentId), ["with-time"]);
});
