// #1273 values 11 and 12 (docs/specs/first-try.md, journey answer-heard, Test plan 10 and 11): a dashboard answer closes the
// question it shows, needs the page's proof, and is told once to the session that asked: after its next tool call, by its
// watch, or at another session's start when nothing of that session runs. Real dashboard, hooks and watch in a temp project.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, withoutPlatformNote } = require("../helpers/project");
const { until } = require("../helpers/ship");
const { apiSample, serve, ask, post, json } = require("../helpers/new-api-sample");

const T = { timeout: 180000 };
for (const key of ["CLAUDE_CODE_SESSION_ID", "TRICKSTER_AGENT", "CLAUDE_PROJECT_DIR"]) delete process.env[key];
const PAGE = { headers: { "sec-fetch-site": "same-origin" } };
const HOOKS = path.join(ROOT, "scripts", "hooks");
const line = (step, text) => `You answered #10 step ${step} on the dashboard: "${text}"`;

/** the sample project with story #10's two questions, asked by session s1; p.answer(text) answers from the page */
async function asked(t) {
  const p = apiSample(t, { withRuns: false });
  p.env = { ...process.env, TRICKSTER_WATCH_MS: "100", TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "..", "gh é.json") };
  fs.writeFileSync(p.env.FAKE_GH_FILE, "[]");
  for (const text of ["Which colour first?", "Which size second?"]) {
    const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "step", "add", "10", "question", text],
      { cwd: p.main, env: { ...p.env, CLAUDE_CODE_SESSION_ID: "s1" }, encoding: "utf8", windowsHide: true, timeout: 90000 });
    assert.equal(done.status, 0, done.stderr);
  }
  p.item = () => p.store.read().items.find((one) => one.id === 10);
  p.open = () => p.item().steps.filter((step) => step.type === "question" && !step.done);
  p.ids = p.open().map((step) => step.id);
  p.dashboard = await serve(t, p.main);
  p.answer = async (text) => {
    const done = await post(p.dashboard, "/api/stories/10/answer", { text, expect: p.item().updatedAt }, PAGE);
    assert.equal(done.status, 200, done.body);
  };
  /** one hook run as Claude Code does it → the context it adds */
  p.hook = (file, input) => {
    const done = spawnSync(process.execPath, [path.join(HOOKS, file)], { input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, encoding: "utf8", windowsHide: true, timeout: 90000 });
    assert.equal(done.status, 0, done.stderr);
    return done.stdout.trim() ? JSON.parse(done.stdout).hookSpecificOutput?.additionalContext || "" : "";
  };
  p.toolUse = () => p.hook("agents-status.js", { hook_event_name: "PostToolUse", session_id: "s1", tool_name: "Read", tool_input: {} });
  return p;
}

test("the page shows one question and its answer closes that step, then the next; the same page state twice is 409", T, async (t) => {
  const p = await asked(t);
  const row = json(await ask(p.dashboard, "/api/state", { token: require("../helpers/dashboard-key").KEY })).stories.find((one) => one.id === 10);
  assert.match(row.needs, /Which colour first\?/);
  assert.doesNotMatch(row.needs, /Which size second\?/);
  const body = { text: "blue", expect: p.item().updatedAt };
  assert.equal((await post(p.dashboard, "/api/stories/10/answer", body, PAGE)).status, 200);
  assert.equal((await post(p.dashboard, "/api/stories/10/answer", body, PAGE)).status, 409);
  assert.deepEqual(p.open().map((step) => step.id), [p.ids[1]]);
  assert.equal(p.item().steps.find((step) => step.id === p.ids[0]).answer, "blue");
  assert.match(p.item().needs, /Which size second\?/);
  await p.answer("large");
  assert.deepEqual(p.open(), []);
  assert.ok(!p.item().needs, p.item().needs);
});

test("an answer without the page's proof is 403 and writes nothing", T, async (t) => {
  const p = await asked(t);
  const before = JSON.stringify(p.item());
  const done = await post(p.dashboard, "/api/stories/10/answer", { text: "blue", expect: p.item().updatedAt }, { headers: {} });
  assert.equal(done.status, 403, done.body);
  assert.equal(JSON.stringify(p.item()), before);
});

test("the asking session hears both answers after its next tool call, once", T, async (t) => {
  const p = await asked(t);
  await p.answer("blue");
  await p.answer("large");
  const said = p.toolUse();
  assert.ok(said.includes(line(p.ids[0], "blue")), said);
  assert.ok(said.includes(line(p.ids[1], "large")), said);
  assert.equal(p.toolUse(), "");
});

test("the watch of an idle asking session stays while its question is open and ends with the answer", T, async (t) => {
  const p = await asked(t);
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "agents", "--watch", "--session", "s1"], { cwd: p.main, env: p.env, windowsHide: true });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { output += chunk; });
  const done = new Promise((resolve) => child.on("close", resolve));
  await until(() => fs.existsSync(path.join(p.dir, "watch-s1.json")) || child.exitCode !== null);
  await p.answer("blue");
  assert.equal(await done, 0, output);
  assert.ok(output.includes(line(p.ids[0], "blue")), output);
});

test("another session takes the line at its start only when no watch and no agent of the asking session runs", T, async (t) => {
  const p = await asked(t);
  await p.answer("blue");
  const start = () => p.hook("welcome.js", { hook_event_name: "SessionStart", session_id: "s2", source: "startup" });
  const agents = path.join(p.dir, "agents-active.json"), watch = path.join(p.dir, "watch-s1.json"), wanted = line(p.ids[0], "blue");
  fs.writeFileSync(agents, JSON.stringify([{ role: "builder", job: "#10 Search ranking", story: 10, since: new Date().toISOString(), session_id: "s1" }]));
  assert.ok(!start().includes(wanted), "an agent of s1 runs");
  fs.writeFileSync(agents, "[]");
  fs.writeFileSync(watch, JSON.stringify({ pid: process.pid }));
  assert.ok(!start().includes(wanted), "a watch of s1 runs");
  fs.rmSync(watch);
  const said = start();
  assert.ok(said.includes(wanted), said);
});

const cli = (p, args, env = {}) => {
  const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.main, env: { ...p.env, ...env }, encoding: "utf8", windowsHide: true, timeout: 90000 });
  assert.equal(done.status, 0, done.stderr);
};
const stopAsk = (p, session) => {
  const done = spawnSync(process.execPath, [path.join(HOOKS, "watch-ask.js")], { input: JSON.stringify({ cwd: p.main, hook_event_name: "Stop", session_id: session }), cwd: p.main, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, encoding: "utf8", windowsHide: true, timeout: 90000 });
  assert.equal(done.status, 0, done.stderr);
  return done.stdout.trim() ? JSON.parse(done.stdout).reason : "";
};
/** story #10 with one question no session asked, its last agent started by session s9 */
async function unsigned(t) {
  const p = apiSample(t, { withRuns: false });
  p.env = { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "..", "gh é.json") };
  fs.writeFileSync(p.env.FAKE_GH_FILE, "[]");
  p.item = () => p.store.read().items.find((one) => one.id === 10);
  cli(p, ["story", "step", "add", "10", "question", "Which colour first?"]);
  p.store.record({ story: "10", kind: "agent-started", by: "hook", data: { role: "card-reviewer", session: "s9" } });
  p.answer = async () => post(await serve(t, p.main), "/api/stories/10/answer", { text: "blue", expect: p.item().updatedAt }, PAGE);
  return p;
}
/** a watch of session s1, running once its marker is there; output() and done (the exit code) */
async function watching(t, p) {
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "agents", "--watch", "--session", "s1"], { cwd: p.main, env: p.env, windowsHide: true });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { output += chunk; });
  const done = new Promise((resolve) => child.on("close", resolve));
  await until(() => fs.existsSync(path.join(p.dir, "watch-s1.json")) || child.exitCode !== null);
  return { done, output: () => output };
}

test("a blocker line is not shown beside a question: the answer is to the question alone, the blocker stays", T, async (t) => {
  const p = await asked(t);
  p.patch(10, { needs: `Blocker: the key is missing\n${p.item().needs}` });
  const row = json(await ask(p.dashboard, "/api/state", { token: require("../helpers/dashboard-key").KEY })).stories.find((one) => one.id === 10);
  assert.equal(row.needs, `Answer step ${p.ids[0]}: Which colour first?`);
  await p.answer("blue");
  assert.match(p.item().needs, /^Blocker: the key is missing/);
});

test("a session start killed while its probes run has not taken the queued line", T, async (t) => {
  const p = await asked(t);
  await p.answer("blue");
  const mark = path.join(p.dir, "probing"), preload = path.join(p.dir, "slow probes.js");
  fs.writeFileSync(preload, `const cp = require("node:child_process"), fs = require("node:fs");
cp.execFile = () => { setImmediate(() => fs.writeFileSync(${JSON.stringify(mark)}, "")); };
setInterval(() => {}, 1000);
`);
  const child = spawn(process.execPath, ["--require", preload, path.join(HOOKS, "welcome.js")], { cwd: p.main, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, windowsHide: true });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  const done = new Promise((resolve) => child.on("close", resolve));
  child.stdin.end(JSON.stringify({ cwd: p.main, hook_event_name: "SessionStart", session_id: "s2", source: "startup" }));
  await until(() => fs.existsSync(mark) || child.exitCode !== null);
  assert.equal(child.exitCode, null, "the hook waits for its probes");
  child.kill();
  await done;
  assert.ok(fs.existsSync(path.join(p.dir, "untold-facts-s1.jsonl")), "the line is still queued");
});

test("a question closed without an answer ends the watch with one line and exit 0", T, async (t) => {
  const p = await asked(t);
  const watch = await watching(t, p);
  for (const id of p.ids) cli(p, ["story", "answer", `10.${id}`, "never mind"]);
  assert.equal(await watch.done, 0, watch.output());
  assert.equal(withoutPlatformNote(watch.output()).trim(), "The question is closed: nothing left to wait for.");
});

test("Stop asks the asking session for a watch while its question is open, once", T, async (t) => {
  const p = await asked(t);
  assert.match(stopAsk(p, "s1"), /question of "Search ranking" is open\. Start in the background: trickster agents --watch --session s1/);
  assert.equal(stopAsk(p, "s2"), "");
});

test("a question no session asked belongs to the session of the story's last agent: Stop asks it and the answer is queued for it", T, async (t) => {
  const p = await unsigned(t);
  assert.match(stopAsk(p, "s9"), /question of "Search ranking" is open/);
  const done = await p.answer();
  assert.equal(done.status, 200, done.body);
  assert.match(fs.readFileSync(path.join(p.dir, "untold-facts-s9.jsonl"), "utf8"), /You answered #10 step \d+ on the dashboard/);
});

test("when the line cannot be written the step still closes and the dashboard's log says why", T, async (t) => {
  const p = await unsigned(t);
  fs.mkdirSync(path.join(p.dir, "untold-facts-s9.jsonl"));
  const done = await p.answer();
  assert.equal(done.status, 200, done.body);
  assert.equal(p.item().steps.find((step) => step.type === "question").done, true);
  assert.match(fs.readFileSync(path.join(p.dir, "logs", "dashboard.log"), "utf8"), /the answer to #10 step \d+ was not queued for its session: \S/);
});

test("an answer goes to the question shown, not to a round cap whose line is gone", T, async (t) => {
  const p = await asked(t);
  p.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id !== 10 ? one
    : { ...one, steps: [...one.steps, { id: 99, type: "question", text: "Round cap: #10 has had 3 rounds", by: "hook", done: false }] })) } }));
  await p.answer("blue");
  assert.equal(p.item().steps.find((step) => step.id === p.ids[0]).answer, "blue");
  assert.ok(!p.item().steps.find((step) => step.id === 99).done);
});
