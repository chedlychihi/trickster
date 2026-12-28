// #1247 journey record-all (docs/specs/lowest-cost.md, Test plan): every agent, check, Codex job and main conversation
// is recorded once, and `runs` shows it. Made-up session records in a temporary Claude home; Codex is the fake script.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const C = require("../helpers/cost");

const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const DAY = 24 * 60;
function setup(t) {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" } }) });
  const home = C.claudeHome(t);
  return { p, home, state: C.stories(p.main) };
}
/** a fresh temp folder, removed after the test */
const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "outside é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left in temp */ } });
  return dir;
};
/** a SubagentStop of builder `id` whose record is `file` */
const stop = (s, file, id = "aaa") => spawnSync(process.execPath, [HOOK], { cwd: s.p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
  env: { ...process.env, CLAUDE_PROJECT_DIR: s.p.main },
  input: JSON.stringify({ hook_event_name: "SubagentStop", cwd: s.p.main, agent_type: "trickster:builder", agent_id: id, agent_transcript_path: file, last_assistant_message: "DONE: built" }) });
/** Three answers: naming #1, none, and #1 with #2 */
function threeAnswers(s, dir = s.p.main, name = "one") {
  const record = C.session(s.home, dir, name);
  record.user(1); record.answer(2, "m1", { output: 101 }, "trickster story show 1");
  record.user(3); record.answer(4, "m2", { output: 102 });
  record.user(5); record.answer(6, "m3", { output: 104 }, "trickster story show 1 && trickster story show 2");
  return record;
}

test("main conversation: an answer naming one story counts for it, the rest is shared; checkout and worktrees, no other project", { timeout: 120000 }, (t) => {
  const s = setup(t);
  threeAnswers(s);
  const wt = C.session(s.home, s.p.wt, "wt");
  wt.user(1); wt.answer(2, "m4", { output: 208 }, "trickster next 2");
  const other = C.session(s.home, s.p.dir, "other");
  other.user(1); other.answer(2, "m5", { output: 416 }, "trickster story show 1");
  C.runs(s.p.main);
  assert.equal(C.mainSum(s.state, 1), 101, "story 1");
  assert.equal(C.mainSum(s.state, 2), 208, "story 2, from the worktree's record");
  assert.equal(C.mainSum(s.state, null), 206, "shared");
});

test("main conversation: a second read adds nothing, a grown record only what it gained", { timeout: 120000 }, (t) => {
  const s = setup(t);
  const record = threeAnswers(s);
  C.runs(s.p.main);
  const first = C.rows(s.state).length;
  C.runs(s.p.main);
  assert.equal(C.rows(s.state).length, first, "no new row");
  record.user(7); record.answer(8, "m6", { output: 208 }, "trickster story log 1 x");
  C.runs(s.p.main);
  assert.equal(C.mainSum(s.state, 1), 309);
  assert.equal(C.mainSum(s.state, null), 206);
});

test("a crash between the row and the read position counts each answer once", { timeout: 120000 }, (t) => {
  const s = setup(t);
  const record = threeAnswers(s);
  C.runs(s.p.main);
  const position = path.join(s.state, "main-read.json");
  assert.ok(fs.existsSync(position), "the read position is <state>/main-read.json");
  const before = fs.readFileSync(position);
  record.user(7); record.answer(8, "m6", { output: 208 }, "trickster story show 1");
  C.runs(s.p.main);
  fs.writeFileSync(position, before); // the rows are written, the position is not
  C.runs(s.p.main);
  assert.equal(C.mainSum(s.state, 1), 309, "after a stale position");
  fs.rmSync(position);
  C.runs(s.p.main);
  assert.equal(C.mainSum(s.state, 1), 309, "after no position at all");
  assert.equal(C.mainSum(s.state, null), 206);
});
test("a continued session: copied answers older than the record itself are not counted", { timeout: 120000 }, (t) => {
  const s = setup(t);
  const record = C.session(s.home, s.p.main);
  record.user(-90000); record.answer(-86400, "old", { output: 512 }, "trickster story show 1");
  record.user(1); record.answer(2, "new", { output: 101 }, "trickster story show 1");
  C.runs(s.p.main);
  assert.equal(C.mainSum(s.state, 1), 101);
});
test("a torn last line is no error and is counted once when it is whole", { timeout: 120000 }, (t) => {
  const s = setup(t);
  const record = C.session(s.home, s.p.main);
  record.user(1); record.answer(2, "m1", { output: 101 }, "trickster story show 1");
  const line = record.answerLine(4, "m2", { output: 208 }, "trickster story show 1");
  record.add(line.slice(0, 40));
  C.runs(s.p.main);
  assert.equal(C.mainSum(s.state, 1), 101);
  record.add(`${line.slice(40)}\n`);
  C.runs(s.p.main);
  assert.equal(C.mainSum(s.state, 1), 309);
});

test("runs --story shows the story's agents, main conversation and checks, the shared part and since when rows exist", { timeout: 120000 }, (t) => {
  const s = setup(t);
  threeAnswers(s);
  C.addRows(s.state, C.agentRow({ tokens: C.tokens(301, 302), seconds: 420 }),
    { kind: "check", for: 1, sha: "abc", lanes: ["unit"], status: "green", seconds: 780, at: new Date().toISOString() });
  const out = C.runs(s.p.main, "--story", "1");
  for (const n of [101, 301, 302]) assert.ok(C.shows(out, n), `${n} in:\n${out}`);
  assert.match(out, /builder/);
  assert.match(out, /\b7 min\b/);
  assert.match(out, /\b13 min\b/);
  assert.match(out, /shared/i);
  assert.match(out, /since/i);
});
test("runs --since shows every story of the time and the shared part, no older run", { timeout: 120000 }, (t) => {
  const s = setup(t);
  C.addRows(s.state, C.agentRow({ tokens: C.tokens(301, 0) }), C.agentRow({ story: 2, agentId: "bbb", tokens: C.tokens(302, 0) }),
    C.agentRow({ story: null, agentId: "ccc", tokens: C.tokens(303, 0) }), C.agentRow({ agentId: "ddd", tokens: C.tokens(909, 0) }, 10 * DAY));
  const out = C.runs(s.p.main, "--since", "7d");
  for (const n of [301, 302, 303]) assert.ok(C.shows(out, n), `${n} in:\n${out}`);
  assert.ok(!C.shows(out, 909), out);
  assert.match(out, /shared/i);
});

test("a resumed agent counts each token once, also past a run without tokens and a --since that cuts its first run", { timeout: 120000 }, (t) => {
  const s = setup(t);
  C.addRows(s.state, C.agentRow({ tokens: C.tokens(111, 222), seconds: 420 }, 10 * DAY), C.agentRow({ seconds: 300 }, 9),
    C.agentRow({ tokens: C.tokens(444, 777), seconds: 660 }, 8));
  const all = C.runs(s.p.main, "--story", "1");
  for (const n of [111, 222, 333, 555]) assert.ok(C.shows(all, n), `${n} in:\n${all}`);
  assert.ok(!C.shows(all, 999) && !C.shows(all, 555 + 444), "the whole records are never summed");
  const cut = C.runs(s.p.main, "--since", "7d");
  assert.ok(C.shows(cut, 333) && C.shows(cut, 555), cut);
  assert.ok(!C.shows(cut, 444) && !C.shows(cut, 777), cut);
  assert.match(cut, /\| 16 min \|/, "seconds as written: 5 and 11 min");
  assert.match(cut, /without 1 run/);
});

test("a resumed agent whose earlier row has expired shows not measured, never the whole record", { timeout: 120000 }, (t) => {
  const s = setup(t);
  const fact = (ago) => JSON.stringify({ ts: new Date(Date.now() - ago * C.MIN).toISOString(), story: "1", kind: "agent-stopped", by: "hook", data: { role: "builder", agentId: "aaa" } });
  fs.appendFileSync(path.join(s.state, "facts.jsonl"), `${fact(40 * DAY)}\n${fact(1)}\n`);
  C.addRows(s.state, C.agentRow({ tokens: C.tokens(444, 777) }));
  const out = C.runs(s.p.main, "--story", "1");
  assert.match(out, /not measured/);
  assert.match(out, /without 1 run/);
  assert.ok(!C.shows(out, 444) && !C.shows(out, 777), out);
});

test("a missing number prints not measured, never 0, and its total says how many runs it lacks", { timeout: 120000 }, (t) => {
  const s = setup(t);
  C.addRows(s.state, C.agentRow({ tokens: C.tokens(111, 222) }), C.agentRow({ agentId: "bbb", tokens: null, seconds: null }));
  const out = C.runs(s.p.main, "--story", "1");
  assert.match(out, /not measured/);
  assert.match(out, /without 1 run/);
});
test("an agent record outside Claude's folder, or none at all, is no error", { timeout: 120000 }, (t) => {
  const s = setup(t);
  assert.equal(stop(s, path.join(tmp(t), "x.jsonl"), "bbb").status, 0);
  assert.equal(stop(s, path.join(s.home, "projects", "none.jsonl"), "ccc").status, 0);
  assert.deepEqual(C.rows(s.state).filter((row) => row.kind === "agent").map((row) => row.tokens), [null, null]);
  assert.match(C.runs(s.p.main, "--since", "7d"), /not measured/);
});
test("an agent record over 50 MB is counted", { timeout: 120000 }, (t) => {
  const s = setup(t);
  const file = path.join(s.home, "projects", "agents", "big.jsonl");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ type: "assistant", message: { id: "m1", usage: { input_tokens: 0, output_tokens: 101 } } })}\n`);
  const pad = `${JSON.stringify({ type: "user", pad: "x".repeat(1024 * 1024) })}\n`;
  for (let i = 0; i < 51; i += 1) fs.appendFileSync(file, pad);
  assert.equal(stop(s, file).status, 0);
  assert.equal(C.rows(s.state).find((row) => row.kind === "agent").tokens?.output, 101);
});

test("two GitHub checks of one commit and result show once, the longer one", { timeout: 120000 }, (t) => {
  const s = setup(t);
  const row = (seconds) => ({ kind: "check", on: "github", story: 1, for: 1, sha: "abc123", lanes: ["unit"], status: "green", answer: "green", seconds, at: new Date().toISOString() });
  C.addRows(s.state, row(480), row(660));
  const out = C.runs(s.p.main, "--story", "1");
  assert.match(out, /\b11 min\b/);
  assert.doesNotMatch(out, /\b8 min\b/);
});

test("a check keeps the story its command names in `for`, and is no end check for the built gate", { timeout: 120000 }, (t) => {
  const L = require("../helpers/lanes");
  const p = L.fixture(t);
  C.claudeHome(t);
  L.seed(p);
  const state = C.stories(p.main);
  const done = L.check(p, ["--story", "1", "--lane", "A", "--no-post"]);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  const row = C.rows(state).findLast((one) => one.kind === "check");
  assert.equal(String(row.for), "1");
  assert.equal(row.story, undefined, "`story` on a check row means end check");
});

/** the Codex fixture, its fake printing `said`; the job run to its end */
function codexJob(t, said) {
  const { fixture } = require("../helpers/codex");
  const p = fixture(t);
  C.claudeHome(t);
  const fake = path.join(p.bin, "codex");
  fs.writeFileSync(fake, fs.readFileSync(fake, "utf8").replace("process.stdin.on('end', () => {", `process.stdin.on('end', () => {\n process.stdout.write(${JSON.stringify(said)});`));
  const done = p.run(["run", "1"]);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  return p;
}

test("a Codex job writes one row, not an agent's, with the last tokens-used total", { timeout: 120000 }, (t) => {
  const p = codexJob(t, "tokens used\n111\nmore work\ntokens used\n1,987\n");
  const made = C.rows(p.store.dir).filter((row) => row.kind === "codex");
  assert.equal(made.length, 1);
  assert.equal(made[0].story, 1);
  assert.ok(made[0].seconds >= 0);
  assert.match(C.runs(p.main, "--story", "1"), /(?<!\d)1,?987(?!\d)/);
  const { readAgentRuns } = require("../../scripts/lib/agent-runs");
  assert.deepEqual(readAgentRuns(p.store.dir), [], "no reader of agent runs sees it");
});

test("a Codex job whose log has no tokens-used line is not measured", { timeout: 120000 }, (t) => {
  const p = codexJob(t, "worked\n");
  assert.equal(C.rows(p.store.dir).filter((row) => row.kind === "codex").length, 1);
  assert.match(C.runs(p.main, "--story", "1"), /not measured/);
});

test("main rows are never read as agent runs: a builder's BLOCKED stays its story's newest run", { timeout: 120000 }, (t) => {
  const s = setup(t);
  C.addRows(s.state, C.agentRow({ outcome: "BLOCKED" }));
  threeAnswers(s);
  C.runs(s.p.main);
  assert.ok(C.rows(s.state).some((row) => row.kind === "main"));
  const { readAgentRuns } = require("../../scripts/lib/agent-runs");
  assert.deepEqual(readAgentRuns(s.state).map((row) => [row.role, row.outcome]), [["builder", "BLOCKED"]]);
});

test("a merge alone records what the sessions gained; runs beside a merge count each answer once", { timeout: 120000 }, async (t) => {
  const { gating } = require("../helpers/merge-gate");
  const p = gating(t);
  const home = C.claudeHome(t);
  p.env.CLAUDE_CONFIG_DIR = home;
  const record = C.session(home, p.main);
  for (let i = 0; i < 200; i += 1) { record.user(i * 2 + 1); record.answer(i * 2 + 2, `m${i}`, { output: 3 }); }
  p.commit("A/change.txt", "change\n");
  p.publish();
  const merge = p.start("merge", ["1"]);
  const readers = [1, 2, 3].map(() => C.start(t, p.main, ["runs", "--since", "7d"]));
  const [merged, ...read] = await Promise.all([merge.done, ...readers]);
  assert.equal(merged.code, 0, merged.output);
  for (const one of read) assert.equal(one.code, 0, one.output);
  C.runs(p.main);
  assert.equal(C.mainSum(p.state, null), 600, "each answer in one row");
  record.user(1000); record.answer(1001, "late", { output: 208 });
  p.commit("A/change.txt", "again\n");
  p.publish();
  const again = p.merge();
  assert.equal(again.status, 0, p.say(again));
  assert.equal(C.mainSum(p.state, null), 808, "read by the merge itself");
});
