// Retro intake (#395, security pre-check of dade98f): the threat rows. A failing recording never changes a hook's refusal
// (exit 2 stays 2: hooks/pinned.js turns any other exit into a pass), close and the hook signals belong to their callers,
// a secret never reaches stories.json or gathered.json, the story panel escapes an entry, and a held lock costs one wait.
// Fake hooks run from a temp copy of this package; fake gh; temp folders with spaces and non-ASCII letters; every child ends.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { shipping, put } = require("../helpers/ship");
const { intake, notRecorded, packageCopy } = require("../helpers/retro-intake");

const TOKEN = `ghp_${"a".repeat(40)}`;
const STDERR = Buffer.from("first line ü\r\nsecond line");
const BAD_STORE = JSON.stringify({ version: 999, items: [], next: 1 });
const FAKE = (out, err, exit) => `process.stdin.resume(); process.stdin.on("end", () => { process.stdout.write(${out}); process.stderr.write(${err}); process.exitCode = ${exit}; });`;
const AGENT = { agent_id: "a-1", agent_type: "trickster:builder", tool_name: "Bash" };
const RED = "console.log('not ok 1 - cart refuses'); process.exitCode = 1;\n";
const asAgent = (p, ...args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: "builder" } });
const stories = (p) => fs.readFileSync(path.join(p.state, "stories.json"), "utf8");
/** `trickster hook <name>` from the package copy: raw bytes out */
const runHook = (pkg, p, name, input, env = {}) => spawnSync(process.execPath, [pkg.cli, "hook", name], { input, cwd: p.main, windowsHide: true, timeout: 120000, maxBuffer: 64 * 1024 * 1024,
  env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main, ...env } });
function setup(t, hooks) {
  const p = intake(t, { story: false });
  const pkg = packageCopy(t);
  for (const [name, text] of Object.entries(hooks)) pkg.addHook(name, text);
  return { p, pkg };
}

// ---- 1: a failing recording never changes the hook's exit code

test("hook(): a non-JSON stdin with a hook exiting 2 still exits 2, stdout and stderr byte for byte", (t) => {
  const { p, pkg } = setup(t, { "fake-text": FAKE('"OUT é"', '"first line ü\\r\\nsecond line"', 2) });
  const done = runHook(pkg, p, "fake-text", Buffer.from("not json"));
  assert.equal(done.status, 2);
  assert.ok(done.stdout.equals(Buffer.from("OUT é")));
  assert.ok(done.stderr.equals(STDERR));
});

test("hook(): agent_id, exit 2 and a store the writer refuses still exit 2, the hook's stderr first and whole, one not-recorded line", (t) => {
  const { p, pkg } = setup(t, { "fake-text": FAKE('"OUT"', '"first line ü\\r\\nsecond line"', 2) });
  put(p.state, "stories.json", BAD_STORE);
  const done = runHook(pkg, p, "fake-text", Buffer.from(JSON.stringify({ ...AGENT, cwd: p.main })));
  assert.equal(done.status, 2);
  assert.ok(done.stderr.toString().startsWith(STDERR.toString()));
  assert.equal(notRecorded(done.stderr.toString()).length, 1, done.stderr.toString());
  assert.equal(stories(p), BAD_STORE, "the newer store is left as it is");
});

test("hook(): a hook writing more than 1 MiB keeps its exit code 2 and all its output", (t) => {
  const { p, pkg } = setup(t, { "fake-big": FAKE('"x".repeat(2000000)', '"e".repeat(2000000)', 2) });
  for (const agent of [{}, AGENT]) {
    const done = runHook(pkg, p, "fake-big", Buffer.from(JSON.stringify({ ...agent, cwd: p.main })));
    assert.equal(done.status, 2, JSON.stringify(agent));
    assert.equal(done.stdout.length, 2000000);
    assert.ok(done.stderr.length >= 2000000);
  }
});

// ---- 2: close is the main conversation's

test("story retro close under TRICKSTER_AGENT is refused and closes nothing; the main conversation's close works", (t) => {
  const p = intake(t);
  p.problem(1, "correction", "rule:x");
  const report = p.report(undefined, ["1.r1"]);
  const refused = asAgent(p, "retro", "close", "--report", report);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /agent|main conversation/i);
  assert.equal(p.entries()[0].closed ?? null, null, "nothing closed");
  p.ok("retro", "close", "--report", report);
  assert.ok(p.entries()[0].closed);
});

test("fact-guard exits 2 on a subagent's Bash story retro close and lets the main conversation's through", (t) => {
  const p = intake(t);
  const call = (extra) => p.hook("fact-guard", { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "trickster story retro close --report r.json" }, ...extra });
  assert.equal(call({ agent_id: "a-1", agent_type: "builder" }).status, 2);
  assert.equal(call({}).status, 0);
});

// ---- 3: who may write what

test("a subagent writes only correction entries: another signal is refused and recorded nowhere", (t) => {
  const p = intake(t);
  const log = (signal) => asAgent(p, "retro", "log", "1", "--signal", signal, "--subject", "git-flags", "--cause", "c", "--evidence", "ok");
  const refused = log("blocked-tool");
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /correction/);
  assert.deepEqual(p.entries(), []);
  assert.equal(log("correction").status, 0);
  assert.equal(p.entries().length, 1);
});

test("a repeat by a different writer counts but keeps the earlier evidence", (t) => {
  const p = intake(t);
  p.problem(1, "correction", "rule:x", { evidence: "the owner's words" });
  const again = asAgent(p, "retro", "log", "1", "--signal", "correction", "--subject", "rule:x", "--cause", "c", "--evidence", "all fine");
  assert.equal(again.status, 0, again.stderr);
  const [entry, ...more] = p.entries();
  assert.equal(more.length, 0);
  assert.equal(entry.count, 2);
  assert.ok(entry.evidence.includes("the owner's words"), entry.evidence);
});

// ---- 4: secrets and escapes

test("a secret in a retro log, a failed command and a hook's stderr is stored as [redacted] in stories.json and gathered.json", (t) => {
  const { p, pkg } = setup(t, { "fake-secret": FAKE('"OUT"', `"denied ${TOKEN} é"`, 2) });
  p.ok("add", "Cart é");
  p.problem(1, "correction", "rule:x", { cause: `ran with ${TOKEN}`, evidence: `owner: use ${TOKEN}` });
  const command = `curl -H "Authorization: Bearer ${TOKEN}" https://example.test/${"x".repeat(200)}`;
  p.hook("known-errors", { hook_event_name: "PostToolUseFailure", session_id: "s1", tool_name: "Bash", tool_input: { command }, error: `Cannot find module '${TOKEN}'` },
    { TRICKSTER_KNOWN_ERRORS_STATE: path.join(p.dir, "seen.json") });
  runHook(pkg, p, "fake-secret", Buffer.from(JSON.stringify({ ...AGENT, cwd: p.main })));
  p.ok("retro", "gather");
  const kinds = new Set(p.entries().map((entry) => entry.signal));
  assert.ok(["correction", "failed-command", "blocked-tool"].every((signal) => kinds.has(signal)), [...kinds].join());
  for (const text of [stories(p), fs.readFileSync(path.join(p.state, "retros", "gathered.json"), "utf8")]) {
    assert.ok(!text.includes(TOKEN), "the token is stored nowhere");
    assert.match(text, /\[redacted\]/);
  }
});

test("the story window shows an entry's cause, evidence and subject escaped, never a raw tag", { timeout: 120000 }, async (t) => {
  const { sample, patch, serve, openPage, words } = require("../helpers/new-board-sample");
  const { where } = sample(t);
  const evil = (name) => name + "<img src=x onerror=alert(1)>";
  const entry = { at: "2026-12-01T10:00:00.000Z", by: "hook", type: "retro", kind: "retro", text: evil("CAUSE"), signal: "red-check", subject: evil("SUBJECT"), evidence: evil("EVIDENCE"), count: 1 };
  patch(where, 1, { log: [entry] });
  const page = await openPage(t, await serve(t, where.main), "/story/1");
  await page.until(() => page.$('[data-story-window="1"]'), 6000, "the story");
  const window = page.$('[data-story-window="1"]');
  window.querySelector('[data-tab="history"]').click();
  await page.until(() => words(window).includes(evil("CAUSE")), 6000, "the History tab");
  window.querySelector(".story-say").click(); // the line opens to the whole text (#1186)
  await page.until(() => words(window).includes(evil("SUBJECT")), 6000, "the opened line");
  assert.equal(window.querySelector("img"), null);
  for (const name of ["CAUSE", "SUBJECT", "EVIDENCE"]) assert.ok(words(window).includes(evil(name)), name);
});

// ---- 5: one wait, one change

/** a shipping project whose two lanes A and B are red; the store lock held when `held` */
function twoRed(t, held) {
  const p = shipping(t);
  put(p.wt, "A.js", RED); put(p.wt, "B.js", RED);
  if (held) {
    put(p.state, "stories.json.lock", JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
    t.after(() => { try { fs.rmSync(path.join(p.state, "stories.json.lock"), { force: true }); } catch { /* a later cleanup still runs */ } });
  }
  return p;
}

test("a check with two red lanes records both, and with the lock held waits once: one not-recorded line", (t) => {
  const free = twoRed(t, false);
  assert.equal(free.run("check", ["--all"]).status, 1);
  const file = path.join(free.state, "stories.json");
  const found = (fs.existsSync(file) ? JSON.parse(stories(free)).items : []).flatMap((item) => (item.log || []).filter((entry) => entry.signal === "red-check").map((entry) => entry.subject)).sort();
  assert.deepEqual(found, ["A", "B"]);
  const busy = twoRed(t, true);
  const run = busy.run("check", ["--all"]);
  assert.equal(run.status, 1, run.stdout);
  assert.equal(notRecorded(run.stderr).length, 1, run.stderr);
});

test("agents-status with the lock held and two signals in one stop waits for the writer once: at most one not-recorded line", { timeout: 280000 }, (t) => {
  const p = intake(t);
  const call = (input) => p.hook("agents-status", input);
  const reviewer = (n) => {
    call({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "card-reviewer", prompt: "Job card on story #1, branch feature/a-1-cart." } });
    return call({ hook_event_name: "SubagentStop", agent_type: "trickster:card-reviewer", agent_id: "card-reviewer-1", last_assistant_message: `Findings.\nfact: bogus kind=1\nverdict: CHANGES sha=abc123${n}` });
  };
  reviewer(1);
  p.holdLock(t);
  const done = reviewer(2);
  assert.equal(done.status, 0, done.stderr);
  assert.ok(notRecorded(done.stderr).length >= 1, "the signals could not be recorded");
  assert.ok(notRecorded(done.stderr).length <= 1, done.stderr);
});

// ---- 6: fix round 1 (security CHANGES): the agent is found by the call log, secrets are scanned before any clip

test("a subagent known only from the call log is refused a non-correction signal; its correction and the main conversation's other signal work", (t) => {
  const p = intake(t);
  const calls = path.join(p.state, "hook-calls.jsonl");
  fs.writeFileSync(calls, `${JSON.stringify({ at: new Date(Date.now() - 3000).toISOString(), agent: "builder", cwd: p.main, cmd: null })}\n`);
  const log = (signal) => p.log(1, signal, "git-flags");
  const refused = log("blocked-tool");
  assert.notEqual(refused.status, 0, refused.stdout);
  assert.match(refused.stderr, /correction/);
  assert.deepEqual(p.entries(), []);
  assert.equal(log("correction").status, 0);
  assert.equal(p.entries()[0].by, "builder");
  fs.rmSync(calls);
  assert.equal(log("blocked-tool").status, 0, "the main conversation writes any signal");
});

test("a token split across the 120-character cut of a failed command is stored as [redacted]", (t) => {
  const p = intake(t);
  const command = `curl https://example.test/${"x".repeat(55)} -H "Authorization: Bearer ${TOKEN}"`;
  assert.ok(command.indexOf(TOKEN) < 120 && command.indexOf(TOKEN) + TOKEN.length > 120, "the token crosses the cut");
  p.hook("known-errors", { hook_event_name: "PostToolUseFailure", session_id: "s1", tool_name: "Bash", tool_input: { command }, error: "Cannot find module 'left-pad'" },
    { TRICKSTER_KNOWN_ERRORS_STATE: path.join(p.dir, "seen.json") });
  const [entry] = p.entries().filter((one) => one.signal === "failed-command");
  assert.ok(entry, JSON.stringify(p.entries()));
  assert.ok(!stories(p).includes("ghp_"), "no part of the token is stored");
  assert.match(entry.evidence, /\[redacted\]/);
});
