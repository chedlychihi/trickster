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
