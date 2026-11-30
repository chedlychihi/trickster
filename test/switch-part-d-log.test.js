// Switch part D, value 1 (#378; docs/specs/switch-part-d.md): the agent run log. A SubagentStop appends one row to
// <state>/runs.jsonl (role, story, tokens from the transcript, outcome); the Runs page lists them escaped.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("./helpers/project");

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

test("a missing, linked, foreign or huge transcript gives tokens null, still a row, and never fails the hook", (t) => {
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
  const big = path.join(s.config, "projects", "p", "big.jsonl");
  fs.writeFileSync(big, `${usage("m1", 1, 1)}\n`);
  fs.truncateSync(big, 51 * 1024 * 1024);
  files.push(big, "\\\\host\\share\\x.jsonl", 7);
  for (const file of files) assert.equal(stop(s, { agent_transcript_path: file, agent_id: `i${String(file).length}` }).status, 0);
  const rows = rowsOf(s.p);
  assert.equal(rows.length, files.length);
  assert.ok(rows.every((row) => row.tokens === null), "no readable transcript: null tokens");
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

test("the Runs page lists agent rows escaped and drops a bad row; a future row is clamped", () => {
  const { agentRunsSection } = require(path.join(ROOT, "scripts", "dashboard", "checks.js"));
  const now = Date.now();
  const html = agentRunsSection({ now, agentRuns: [
    { kind: "agent", role: "builder", story: 12, at: new Date(now - 60000).toISOString(), seconds: 90, tokens: { input: 1200, output: 30, cacheRead: 0, cacheWrite: 0 }, outcome: "DONE" },
    { kind: "agent", role: '"><img src=x onerror=1>', story: '1" onmouseover="x', at: "garbage", tokens: { input: {} }, outcome: "red x" },
    { kind: "agent", role: "reviewer", story: null, at: new Date(now + 1e10).toISOString(), outcome: "weird" },
  ] });
  assert.match(html, /Agent runs/);
  assert.match(html, /<a class="id-pill" href="\/story\/12">#12<\/a>/, "the story as the board's pill");
  assert.doesNotMatch(html, /onerror|onmouseover|<img/);
  assert.match(html, /ended/, "an outcome outside the list reads ended");
  assert.equal((html.match(/data-agent-run(?!s)/g) || []).length, 2, "the garbage-time row is dropped");
});

test("the Runs page puts Agent runs under the check runs", () => {
  const { runsPage } = require(path.join(ROOT, "scripts", "dashboard", "checks.js"));
  const now = Date.now();
  const html = runsPage({ now, checks: [{ id: "r1", at: new Date(now - 1000).toISOString(), red: false, seconds: 5, lanes: [{ name: "lib", status: "green" }] }],
    agentRuns: [{ kind: "agent", role: "builder", story: 3, at: new Date(now - 60000).toISOString(), outcome: "DONE" }] });
  assert.ok(html.indexOf('data-run="r1"') >= 0 && html.indexOf('data-run="r1"') < html.indexOf("Agent runs"), "check runs first");
});
