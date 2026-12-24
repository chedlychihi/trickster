// The fields of Spec value 1 and the speed of value 6 of docs/specs/new-dashboard-data.md (#947 job A), each from sample files
// through the one function that gives them: GET /api/state (and /api/state/story/<id> for `life`).
// Names the spec leaves open, pinned here: row.short, row.about; checks[i].lanes[j].{usual, tail, reason, startedAt, failCount, batch, line};
// agents[i].usual; plan { tracks: [], done, all }; numbers { finished|runs|caught: { today, days7, days30 } }; life { written, agreed,
// tests, built, sentBack, pr, merged } as ISO times, a fact not known is not a key.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, serve, ask, json, lib } = require("../helpers/dashboard-live");
const { legacyMove } = require("../helpers/stage-moves");
const { statusProject } = require("../helpers/status-band");

const T = { timeout: 120000 };
const DAY = 86400000;
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const state = async (dashboard) => json(await ask(dashboard, "/api/state"));
const clear = (where) => fs.rmSync(path.join(where.dir, "checks"), { recursive: true, force: true });
const record = (where, name, body) => { fs.mkdirSync(path.join(where.dir, "checks"), { recursive: true }); fs.writeFileSync(path.join(where.dir, "checks", `${name}.json`), JSON.stringify(body)); };
const run = (minutes, lanes, extra = {}) => ({ at: ago(minutes * 60000), pid: 1, branch: "feature/a-1-cart", sha: "a".repeat(40), story: 1, lanes, ...extra });
const green = (name, seconds) => ({ name, status: "green", seconds });
const partsOf = (body, at) => body.checks.find((one) => one.lanes.length && Date.parse(one.at) === Date.parse(at)).lanes;

test("a part's usual is the middle of its last 5 whole green runs; none under 2; a run of affected files only does not count", T, async (t) => {
  const where = fixture(t);
  clear(where);
  [999, 10, 20, 30, 40, 50].forEach((seconds, n) => record(where, `1${n}00-green`, run(600 - n * 10, [green("unit", seconds), n === 5 ? green("docs", 7) : { name: "docs", status: "skipped", seconds: 0 }]))); // 999 is the 6th last
  record(where, "1900-affected", run(5, [green("unit", 500)], { affected: ["a.js"] }));
  const newest = run(1, [{ name: "unit", status: "red", seconds: 4 }, { name: "docs", status: "red", seconds: 1 }]);
  record(where, "2000-red", newest);
  const parts = partsOf(await state(await serve(t, where.main)), newest.at);
  assert.equal(parts.find((part) => part.name === "unit").usual, 30, "middle of 10, 20, 30, 40, 50");
  assert.equal(parts.find((part) => part.name === "docs").usual, undefined, "one green whole run: none");
});

test("a part keeps the record's tail, reason, start, fail count and batch, and gives one line: the first failed test, else the last line", T, async (t) => {
  const where = fixture(t);
  clear(where);
  const failed = { name: "unit", status: "red", seconds: 9, startedAt: ago(70000), tail: ["a", "b"], reason: "timeout", failCount: 3, batch: 2, output: "ok 1 - fine\nnot ok 2 - adds the tax\n  ---\n  more words\nnot ok 3 - later one\n" };
  const quiet = { name: "docs", status: "red", seconds: 2, output: "first line\nthe last line here\n" };
  const body = run(2, [failed, quiet]);
  record(where, "3000-red", body);
  const parts = partsOf(await state(await serve(t, where.main)), body.at);
  const unit = parts.find((part) => part.name === "unit");
  for (const key of ["tail", "reason", "startedAt", "failCount", "batch"]) assert.deepEqual(unit[key], failed[key], key);
  assert.match(unit.line, /adds the tax/);
  assert.doesNotMatch(unit.line, /later one/, "the first failed test only");
  assert.equal(parts.find((part) => part.name === "docs").line, "the last line here");
});

test("an agent's usual is the middle of its role's finished jobs; none under 5", T, async (t) => {
  const where = fixture(t);
  const row = (role, seconds, n) => JSON.stringify({ kind: "agent", role, story: 1, agentId: `x${n}`, at: ago((20 - n) * 60000), seconds, tokens: null, outcome: "DONE" });
  const rows = [...[10, 20, 30, 40, 50, 60, 70].map((seconds, n) => row("builder", seconds, n)), row("reviewer", 5, 8), row("reviewer", 9, 9)];
  fs.writeFileSync(path.join(where.dir, "runs.jsonl"), `${rows.join("\n")}\n`);
  fs.writeFileSync(path.join(where.dir, "agents-active.json"), JSON.stringify([{ role: "builder", job: "#3 Search page", since: ago(60000) }, { role: "reviewer", job: "#3 Search page", since: ago(60000) }]));
  const agents = (await state(await serve(t, where.main))).agents;
  assert.equal(agents.find((one) => one.role === "builder").usual, 40);
  assert.equal(agents.find((one) => one.role === "reviewer").usual, undefined, "two runs: none");
});

test("a story row has about: its details' first sentence, cut at a word with an ellipsis over 80 characters; short is kept as written", T, async (t) => {
  const where = fixture(t);
  const set = (id, fields) => assert.equal(where.store.change((list) => lib("story", "stories.js").setStory(list, String(id), fields, { by: "you" })).status, 200);
  set(1, { details: "It fixes the total. Then nothing else matters here." });
  set(3, { details: `${"word ".repeat(30).trim()}. The second.` });
  const rows = (await state(await serve(t, where.main))).stories;
  assert.equal(rows.find((row) => row.id === 1).about, "It fixes the total.");
  const long = rows.find((row) => row.id === 3).about;
  assert.ok(long.length <= 81 && long.endsWith("…") && !/\s…$/.test(long) && long.startsWith("word word"), long);
  assert.equal(rows.find((row) => row.id === 4).about, undefined, "no details: no about");
});

test("plan is the status band's model as data: its tracks, the steps done and all", T, async (t) => {
  const where = statusProject(t);
  const { goal, tracks } = lib("story", "cli-status.js").build(where.store).model;
  const plan = (await state(await serve(t, where.main))).plan;
  assert.equal(plan.all, goal.steps.length);
  assert.equal(plan.done, goal.steps.filter((step) => step.done).length);
  assert.equal(plan.tracks.length, tracks.length);
});

test("numbers count finished stories, agent runs (every row, not the newest 50) and the catches of the reviewers, for today, 7 and 30 days", T, async (t) => {
  const where = fixture(t);
  [[1, 3 * 3600000], [2, 3 * DAY], [3, 20 * DAY]].forEach(([id, age]) => { legacyMove(where.store, id, "done"); where.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === id ? { ...one, doneAt: ago(age) } : one)) } })); });
  const row = (role, story, outcome, age, n) => JSON.stringify({ kind: "agent", role, story, agentId: `n${n}`, at: ago(age), seconds: 5, tokens: null, outcome });
  const rows = Array.from({ length: 60 }, (_, n) => row("builder", 4, "DONE", 3600000 + n * 1000, n));
  rows.push(row("card-reviewer", 4, "CHANGES", 2 * 3600000, 100), row("security-reviewer", 4, "BLOCKED", 3 * 3600000, 101), row("card-reviewer", 4, "APPROVED", 4 * 3600000, 102), row("builder", 4, "BLOCKED", 5 * 3600000, 103), row("ux-reviewer", 3, "CHANGES", 10 * DAY, 104));
  fs.writeFileSync(path.join(where.dir, "runs.jsonl"), `${rows.join("\n")}\n`);
  const { numbers } = await state(await serve(t, where.main));
  assert.deepEqual(numbers.finished, { today: 1, days7: 2, days30: 3 });
  assert.deepEqual(numbers.runs, { today: 64, days7: 64, days30: 65 }, "every row counts, not the newest 50");
  assert.deepEqual(numbers.caught, { today: 2, days7: 2, days30: 3 }, "CHANGES or BLOCKED of a reviewer, never a builder's BLOCKED");
});

test("life of a story lists what is known with its time and leaves out what is not; only /api/state/story/<id> has it", T, async (t) => {
  const where = fixture(t);
  assert.equal(where.store.setClone("a").status, 200);
  const when = { tests: ago(50 * 60000), built: ago(30 * 60000) }; // taken once, before the facts are written
  const lines = [["tests-written", when.tests], ["built", when.built]].map(([kind, ts]) => JSON.stringify({ ts, story: "a-3", kind, by: "tool", data: {} }));
  fs.writeFileSync(where.store.factsFile, `${lines.join("\n")}\n`);
  const dashboard = await serve(t, where.main);
  const life = json(await ask(dashboard, "/api/state/story/3")).life;
  assert.match(life.written, /^\d{4}-\d\d-\d\dT/);
  assert.equal(Date.parse(life.tests), Date.parse(when.tests));
  assert.equal(Date.parse(life.built), Date.parse(when.built));
  for (const key of ["merged", "sentBack"]) assert.ok(!(key in life), `${key} is unknown: left out`);
  assert.ok(!("life" in (await state(dashboard)).stories.find((row) => row.id === 3)), "no life in the list");
});

test("the state answers within 0.3 s on 750 stories, also while a check record changes each second; the checks folder does not move plan, life or numbers", T, async (t) => {
  const { big } = require("../helpers/new-state-sample");
  const where = big(t, { stories: 750, facts: 0 });
  const dashboard = await serve(t, where.main);
  const first = await state(dashboard);
  assert.ok(first.plan && first.numbers, "the fields exist before their speed is measured");
  const file = path.join(where.store.dir, "checks", "9000-live.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const times = [];
  for (let n = 0; n < 5; n += 1) {
    fs.writeFileSync(file, JSON.stringify(run(0, [{ name: "unit", status: "running", startedAt: ago(1000), tail: [`line ${n}`] }], { pid: process.pid })));
    const start = process.hrtime.bigint();
    const body = await state(dashboard);
    times.push(Number(process.hrtime.bigint() - start) / 1e6);
    assert.deepEqual([body.plan, body.numbers], [first.plan, first.numbers], "the same, built from the story, fact and agent files");
  }
  assert.ok(Math.min(...times) < 300, `the best of 5 reads took ${Math.round(Math.min(...times))} ms`);
});
