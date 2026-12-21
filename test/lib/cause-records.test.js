// Saved causes (docs/specs/workflow-trust.md value 9, part a): a refusal or red saves one record `<trust>/causes/<id>.json` and its
// full output `<id>.log` beside it; the last output line is `cause: <reason> (<record path>)`. This file: the store (scripts/lib/causes.js),
// the refusing hooks and the agent stop. The CLI writers (check, ship, merge, update, codex): test/ship/cause-records-writers.test.js.
// Choices of this test (the spec leaves them open): `saveCause(trust, entry, { now, err })` returns `{ file, line }` or null and never
// throws; `entry` is { command, story, pr, head, reason, failing, output (the full text) }; the id is `<now>-<uuid>`; `pruneCauses(trust,
// { now, retentionDays })` drops records older than retentionDays by their `at`; the per-hour cap counts records of the last 3600000 ms;
// a failed write leaves the original stderr and adds at most one line; worktree-guard is part (c), not tested here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");

const CAUSES = path.join(ROOT, "scripts", "lib", "causes.js");
const HOOKS = path.join(ROOT, "scripts", "hooks");
const NOW = Date.UTC(2026, 11, 3, 10, 30, 0);
const HOUR = 3600e3;
const SECRETS = ["SECRET", "SECRET2"];
const LEAK = 'curl https://u:SECRET@h/x -H "Authorization: Bearer SECRET2"';
const lib = () => { assert.ok(fs.existsSync(CAUSES), "scripts/lib/causes.js is missing (value 9 is not built)"); return require(CAUSES); };

function trustFolder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster causes é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in temp */ } });
  return dir;
}
const records = (trust) => (fs.existsSync(path.join(trust, "causes")) ? fs.readdirSync(path.join(trust, "causes")).filter((name) => name.endsWith(".json")) : []);
const readRecord = (trust, name) => JSON.parse(fs.readFileSync(path.join(trust, "causes", name), "utf8"));
const everything = (trust) => (fs.existsSync(path.join(trust, "causes")) ? fs.readdirSync(path.join(trust, "causes")).map((name) => fs.readFileSync(path.join(trust, "causes", name), "latin1")).join("\n") : "");
const entry = (extra = {}) => ({ command: "check", story: 7, pr: null, head: "abc1234", reason: "lane unit failed", failing: ["cart total"], output: "✖ cart total (1ms)\n", ...extra });

test("scrub finishes an 80000-pair dotted or dashed lowercase line in under 500 ms", () => {
  const { scrub } = require("../../scripts/checks/secrets");
  for (const pair of ["a.", "a-"]) {
    const text = pair.repeat(80000), started = performance.now();
    scrub(text, {});
    assert.ok(performance.now() - started < 500, `${pair} scrub exceeded 500 ms`);
  }
});

test("a stale causes.lock without a live holder does not stop a save", async (t) => {
  const pid = Number(spawnSync(process.execPath, ["-e", "console.log(process.pid)"], { encoding: "utf8", windowsHide: true }).stdout.trim());
  assert.ok(pid > 0);
  for (const kind of ["directory", "file"]) await t.test(kind, (t) => {
    const trust = trustFolder(t), lock = path.join(trust, "causes.lock");
    if (kind === "directory") fs.mkdirSync(lock);
    else fs.writeFileSync(lock, JSON.stringify({ pid }));
    const old = new Date(Date.now() - 20000); fs.utimesSync(lock, old, old);
    assert.ok(lib().saveCause(trust, entry(), { err: () => {} }), "stale lock reaped");
    assert.equal(records(trust).length, 1);
    assert.ok(!fs.existsSync(lock), "released after saving");
  });
});

test("short secret assignments are stored as [redacted] in records, logs and cause lines", (t) => {
  const trust = trustFolder(t), { saveCause } = lib();
  for (const text of ["password=hunter2", "API_TOKEN: abc123", "?access_token=abcd1234"]) {
    const saved = saveCause(trust, entry({ command: text, reason: text, output: text }));
    const record = JSON.parse(fs.readFileSync(saved.file, "utf8"));
    for (const value of [record.command, record.reason, fs.readFileSync(path.join(trust, "causes", record.output), "utf8"), saved.line]) {
      assert.match(value, /\[redacted\]/); assert.ok(!value.includes(text.split(/[=:] ?/).pop()));
    }
  }
});

test("Unicode direction and formatting controls in a reason never reach the cause line", (t) => {
  const saved = lib().saveCause(trustFolder(t), entry({ reason: "red\u202e\u200b\u200f\u2028\u202d\u2066\u2069check" }));
  assert.match(saved.line, /^cause: redcheck \(/);
  assert.doesNotMatch(saved.line, /[\u200b-\u200f\u2028-\u202e\u2066-\u2069]/);
});

test("saveCause writes one record and its log; the last line is cause: <reason> (<path>)", (t) => {
  const trust = trustFolder(t);
  const saved = lib().saveCause(trust, entry(), { now: NOW });
  assert.deepEqual(records(trust).length, 1);
  const name = records(trust)[0];
  assert.match(name, new RegExp(`^${NOW}-[\\w-]+\\.json$`));
  assert.equal(saved.file, path.join(trust, "causes", name));
  assert.equal(saved.line, `cause: lane unit failed (${saved.file})`);
  const record = readRecord(trust, name);
  assert.deepEqual([record.command, record.story, record.head, record.reason, record.failing], ["check", 7, "abc1234", "lane unit failed", ["cart total"]]);
  assert.equal(Date.parse(record.at), NOW);
  assert.equal(record.output, name.replace(/\.json$/, ".log"));
  assert.equal(fs.readFileSync(path.join(trust, "causes", record.output), "utf8"), "✖ cart total (1ms)\n");
});

test("a file in place of causes/: saveCause returns null, never throws, one stderr line", (t) => {
  const trust = trustFolder(t);
  fs.writeFileSync(path.join(trust, "causes"), "not a folder");
  const said = [];
  assert.equal(lib().saveCause(trust, entry(), { now: NOW, err: (text) => said.push(text) }), null);
  assert.equal(said.join("").trim().split("\n").length, 1, said.join(""));
  assert.equal(fs.readFileSync(path.join(trust, "causes"), "utf8"), "not a folder");
});

test("the log keeps its 64 KB tail; the record stays small", (t) => {
  const trust = trustFolder(t);
  lib().saveCause(trust, entry({ output: `FIRSTLINE\n${"x".repeat(200 * 1024)}\nLASTLINE\n` }), { now: NOW });
  const record = readRecord(trust, records(trust)[0]);
  const log = fs.readFileSync(path.join(trust, "causes", record.output), "utf8");
  assert.ok(Buffer.byteLength(log) <= 64 * 1024, `log ${Buffer.byteLength(log)} bytes`);
  assert.match(log, /LASTLINE/);
  assert.doesNotMatch(log, /FIRSTLINE/);
});

test("600 refusals in one hour keep 500 records; an hour later a record is saved again", (t) => {
  const trust = trustFolder(t);
  const { saveCause } = lib();
  for (let at = 0; at < 600; at += 1) saveCause(trust, entry({ output: "x" }), { now: NOW + at });
  assert.equal(records(trust).length, 500);
  assert.equal(fs.readdirSync(path.join(trust, "causes")).filter((name) => name.endsWith(".log")).length, 500, "a log per record, none without one");
  assert.ok(saveCause(trust, entry(), { now: NOW + HOUR + 1000 }), "the next hour saves");
  assert.equal(records(trust).length, 501);
});

test("the scrub: a URL with a password, a bearer header and an env value appear in no record, log or cause line; ANSI is stripped", (t) => {
  const trust = trustFolder(t);
  process.env.TRICKSTER_TEST_TOKEN = "ENVVALUE9";
  t.after(() => { delete process.env.TRICKSTER_TEST_TOKEN; });
  const saved = lib().saveCause(trust, entry({ command: LEAK, reason: `${LEAK} \u001b[2Jfailed ENVVALUE9`, output: `${LEAK}\n\u001b[31mred\u001b[0m\u001b[2J\nENVVALUE9\n` }), { now: NOW });
  assert.ok(saved, "saved");
  for (const text of [everything(trust), saved.line]) {
    for (const secret of [...SECRETS, "ENVVALUE9"]) assert.ok(!text.includes(secret), `${secret} leaked: ${text.slice(0, 200)}`);
    assert.ok(!/[\u0000-\u0008\u000b-\u001f\u007f]/.test(text), "no control or ANSI character");
  }
});

test("pruneCauses drops a record and its log past retentionDays and keeps a newer one", (t) => {
  const trust = trustFolder(t);
  const { saveCause, pruneCauses } = lib();
  saveCause(trust, entry({ reason: "old" }), { now: NOW - 40 * 24 * HOUR });
  const fresh = saveCause(trust, entry({ reason: "fresh" }), { now: NOW - 2 * 24 * HOUR });
  pruneCauses(trust, { now: NOW, retentionDays: 30 });
  assert.deepEqual(records(trust), [path.basename(fresh.file)]);
  assert.equal(fs.readdirSync(path.join(trust, "causes")).length, 2, "the old log went with its record");
});

// ---------- the refusing hooks (a throwaway git project; the trust folder is <git common dir>/trickster)

const hook = (p, name, input, env = {}) => spawnSync(process.execPath, [path.join(HOOKS, `${name}.js`)], {
  cwd: p.wt, input: JSON.stringify({ cwd: p.wt, ...input }), encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, ...env } });
const trustOf = (p) => path.join(p.main, ".git", "trickster");
const bash = (command, extra = {}) => ({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...extra });
const HOOK_CASES = [
  ["shell-gates", () => bash(`git commit --no-verify -m "${LEAK}"`), /no-verify/],
  ["fact-guard", () => bash(`trickster story fact 1 approved --force "${LEAK}"`, { agent_id: "builder-1", agent_type: "trickster:builder" }), /force/],
  ["references-write", () => ({ hook_event_name: "PreToolUse", tool_name: "Write", agent_type: "trickster:researcher", tool_input: { file_path: "src/SECRET.js" } }), /docs\/references|one file/],
];

for (const [name, input, rule] of HOOK_CASES) {
  test(`${name} refuses with exit 2 and saves one record naming its label and rule, never the raw command`, (t) => {
    const p = project(t, { config: minimalConfig() });
    const run = hook(p, name, input());
    assert.equal(run.status, 2, run.stderr);
    const names = records(trustOf(p));
    assert.equal(names.length, 1, "one record per refusal");
    const record = readRecord(trustOf(p), names[0]);
    assert.match(record.command, new RegExp(name.split("-")[0]));
    assert.match(record.reason, rule);
    const text = everything(trustOf(p));
    for (const word of [...SECRETS, "https://u:", "Bearer", "src/SECRET.js"]) assert.ok(!text.includes(word), `${word} in the record`);
  });

  test(`${name} with a file in place of causes/ still exits 2 with the same message`, (t) => {
    const p = project(t, { config: minimalConfig() });
    const normal = hook(p, name, input());
    fs.mkdirSync(trustOf(p), { recursive: true });
    fs.rmSync(path.join(trustOf(p), "causes"), { recursive: true, force: true });
    fs.writeFileSync(path.join(trustOf(p), "causes"), "a file");
    const failed = hook(p, name, input());
    assert.equal(normal.status, 2);
    assert.equal(failed.status, 2, failed.stderr);
    assert.equal(failed.stdout, normal.stdout);
    assert.ok(failed.stderr.startsWith(normal.stderr), `message kept: ${failed.stderr}`);
    assert.ok(failed.stderr.slice(normal.stderr.length).trim().split("\n").filter(Boolean).length <= 1, "at most one extra stderr line");
  });
}

test("a hook that allows saves no record", (t) => {
  const p = project(t, { config: minimalConfig() });
  assert.equal(hook(p, "shell-gates", bash("git status")).status, 0);
  assert.equal(hook(p, "references-write", { cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Write", agent_type: "trickster:researcher", tool_input: { file_path: "docs/references/x.md" } }).status, 0);
  assert.deepEqual(records(trustOf(p)), []);
});

// ---------- the agent stop: a refused fact line saves its cause as the last step, after the facts

const stopOf = (p, env = {}) => spawnSync(process.execPath, [path.join(HOOKS, "agents-status.js")], {
  cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, ...env },
  input: JSON.stringify({ cwd: p.main, hook_event_name: "SubagentStop", agent_type: "trickster:builder", agent_id: "builder-1",
    last_assistant_message: "DONE: 3 tests.\nfact: tests-written branch=feature/a-1-cart commit=abc1234 failing=3" }) });
const stopProject = (t) => {
  const p = storyProject(t); p.ok("add", "Cart é"); p.trust = path.join(p.main, ".git", "trickster");
  const start = spawnSync(process.execPath, [path.join(HOOKS, "agents-status.js")], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main },
    input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "builder", prompt: "Job card on story #1, branch feature/a-1-cart. Read it with: trickster story card show 1" } }) });
  assert.equal(start.status, 0, start.stderr);
  return p;
};
const stopped = (p) => p.facts().filter((fact) => fact.kind === "agent-stopped");

test("stop: a refused tests-written line saves a record after the agent-stopped fact was written", (t) => {
  const p = stopProject(t);
  const run = stopOf(p);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(stopped(p).length, 1);
  assert.equal(records(p.trust).length, 1, "one record");
  const record = readRecord(p.trust, records(p.trust)[0]);
  assert.match(record.reason, /tests-written/);
  assert.equal(record.story, 1);
  const factsAt = fs.statSync(path.join(p.state, "facts.jsonl")).mtimeMs;
  assert.ok(fs.statSync(path.join(p.trust, "causes", records(p.trust)[0])).mtimeMs >= factsAt, "the record is the last write of the stop");
});

test("stop with a file in place of causes/: same exit code, the facts still written", (t) => {
  const p = stopProject(t);
  fs.mkdirSync(p.trust, { recursive: true });
  fs.writeFileSync(path.join(p.trust, "causes"), "a file");
  const run = stopOf(p);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(stopped(p).length, 1);
  assert.equal(fs.readFileSync(path.join(p.trust, "causes"), "utf8"), "a file");
});

// ---------- pruning at session start

test("session start prunes records past state.retentionDays and keeps a recent one", (t) => {
  const p = project(t, { config: minimalConfig({ state: { retentionDays: 10 } }) });
  const trust = trustOf(p);
  const { saveCause } = lib();
  const old = saveCause(trust, entry({ reason: "old" }), { now: Date.now() - 40 * 24 * HOUR });
  const fresh = saveCause(trust, entry({ reason: "fresh" }), { now: Date.now() - 24 * HOUR });
  const run = spawnSync(process.execPath, [path.join(HOOKS, "welcome.js")], { cwd: p.main, input: JSON.stringify({ cwd: p.main, source: "startup" }),
    encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_LOAD_FACTOR: "3" } });
  assert.equal(run.status, 0, run.stderr);
  assert.ok(!fs.existsSync(old.file), "the old record went");
  assert.ok(fs.existsSync(fresh.file), "the recent record stayed");
});
