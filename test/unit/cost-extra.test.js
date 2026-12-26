// Cost accounting must survive a growing answer without retaining any conversation text.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { projectTemplate, minimalConfig } = require("../helpers/project");
const C = require("../helpers/cost");
const template = projectTemplate({ config: minimalConfig({ branches: { base: "main" } }) });
test.after(() => { try { template.check(); } finally { template.dispose(); } });
function setup(t) {
  const p = template.copy(t), home = C.claudeHome(t);
  return { p, state: C.stories(p.main), record: C.session(home, p.main) };
}

test("story put names both stories, while a quoted mention names neither", { timeout: 120000 }, (t) => {
  const { p, state, record } = setup(t);
  record.user(1); record.answer(2, "put", { output: 101 }, "trickster story put 1 into 2");
  record.user(3); record.answer(4, "quote", { output: 208 }, "echo 'trickster story show 1'");
  C.runs(p.main);
  assert.equal(C.mainSum(state, null), 309);
  assert.equal(C.mainSum(state, 1), 0);
});

test("an answer growing across reads is replaced once, including its story and time", { timeout: 120000 }, (t) => {
  const { p, state, record } = setup(t);
  record.user(1); record.answer(2, "same", { output: 101 });
  C.runs(p.main);
  const position = path.join(state, "main-read.json"), before = fs.readFileSync(position);
  record.answer(61, "same", { output: 208 }, "trickster story show 1");
  C.runs(p.main);
  fs.writeFileSync(position, before);
  C.runs(p.main);
  assert.equal(C.mainSum(state, null), 0);
  assert.equal(C.mainSum(state, 1), 208);
  assert.equal(C.rows(state).filter((row) => row.kind === "main" && row.story === 1).reduce((sum, row) => sum + row.seconds, 0), 60);
  const stored = ["runs.jsonl", "main-read.json"].map((name) => fs.readFileSync(path.join(state, name), "utf8")).join();
  for (const text of ["trickster story show", "go on", "done", "tool_use"]) assert.ok(!stored.includes(text), text);
});

test("missing usage or a missing user timestamp remains unmeasured", { timeout: 120000 }, (t) => {
  const { p, state, record } = setup(t);
  const entry = JSON.parse(record.answerLine(2, "missing", { output: 101 }, "trickster story show 1"));
  delete entry.message.usage;
  record.add(`${JSON.stringify(entry)}\n`);
  const output = C.runs(p.main, "--story", "1");
  const row = C.rows(state).find((one) => one.kind === "main");
  assert.equal(row.tokens, null);
  assert.equal(row.seconds, null);
  assert.match(output, /not measured/);
});

test("records are read with the run log free and under the count's own lock; a row written meanwhile stays", { timeout: 120000 }, (t) => {
  const { p, state, record } = setup(t);
  record.user(1); record.answer(2, "a", { output: 101 }, "trickster story show 1");
  const seen = [], open = fs.openSync;
  t.after(() => { fs.openSync = open; });
  fs.openSync = (file, ...rest) => {
    if (path.basename(String(file)) === path.basename(record.file)) {
      seen.push(["runs.jsonl.lock", "main-read.json.lock"].map((name) => fs.existsSync(path.join(state, name))));
      C.addRows(state, C.agentRow({ agentId: "meanwhile" })); // an agent ends while the record is read
    }
    return open(file, ...rest);
  };
  const config = require("../../scripts/lib/config").loadConfig(p.main);
  require("../../scripts/lib/cost-main").recordMain({ root: p.main, state, config });
  fs.openSync = open;
  assert.deepEqual(seen, [[false, true]]);
  assert.equal(C.mainSum(state, 1), 101);
  assert.ok(C.rows(state).some((row) => row.agentId === "meanwhile"), "the meanwhile row is kept");
});

test("--story keeps shared work to one line; --since gives many runs one line per kind; numbers are short", { timeout: 120000 }, (t) => {
  const { p, state, record } = setup(t);
  record.user(1); record.answer(2, "a", { output: 101 });
  C.addRows(state, C.agentRow({ tokens: C.tokens(3300000, 114000), agentId: "big" }),
    ...Array.from({ length: 8 }, (_, i) => C.agentRow({ story: 2, agentId: `two${i}`, tokens: C.tokens(101, 0) })),
    ...Array.from({ length: 8 }, (_, i) => C.agentRow({ story: null, agentId: `none${i}`, tokens: C.tokens(707, 0) })));
  const asked = C.runs(p.main, "--story", "1", "2");
  for (const id of ["big", "two0", "two7"]) assert.ok(asked.includes(id), asked);
  assert.ok(!asked.includes("none0") && !C.shows(asked, 707), asked);
  assert.equal(asked.split("\n").filter((line) => /not tied to one story/i.test(line)).length, 1, asked);
  assert.match(asked, /not tied to one story.*1 of 1 measured answers \(100%\).*8 agent runs/i);
  assert.match(asked, /\| 3\.3M \| 114k \|/);
  const since = C.runs(p.main, "--since", "7d");
  assert.ok(!since.includes("two0") && !since.includes("none0"), since);
  assert.match(since, /\| agent, 8 runs \| 8 min \| 0 \| 808 \|/);
  assert.match(since, /\| agent, 8 runs \| 8 min \| 0 \| 5656 \|/);
});

test("a count that fails stops neither `runs` nor a built fact", { timeout: 120000 }, (t) => {
  const { p, state, record } = setup(t);
  record.user(1); record.answer(2, "a", { output: 101 }, "trickster story show 1");
  fs.mkdirSync(path.join(state, "main-read.json"), { recursive: true }); // the read position cannot be written
  assert.match(C.runs(p.main, "--since", "7d"), /not measured/);
  fs.mkdirSync(path.join(state, "untold-facts-chat.jsonl")); // the built line cannot be queued
  const done = C.cli(p.main, ["story", "fact", "1", "built", "--force", "built here"], { CLAUDE_CODE_SESSION_ID: "chat" });
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.match(done.stderr, /not measured/);
});

test("a Codex job whose row cannot be written still ends done", { timeout: 120000 }, (t) => {
  const { fixture } = require("../helpers/codex");
  const p = fixture(t);
  C.claudeHome(t);
  fs.mkdirSync(path.join(p.store.dir, "runs.jsonl"), { recursive: true });
  const done = p.run(["run", "1"]);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.match(`${done.stdout}${done.stderr}`, /not measured/);
});
