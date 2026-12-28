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

test("--story keeps shared work to one line; --since gives one row per story and one shared; numbers are short", { timeout: 120000 }, (t) => {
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
  assert.ok(!since.includes("two0") && !since.includes("none0") && !since.includes("big"), since);
  assert.match(since, /^\| Story \| Agents \| Main conversation \| Codex \| Checks \| Written \| Re-read \|$/m);
  assert.match(since, /^\| #2 \| 8 min \| - \| - \| - \| 808 \| 0 \|$/m);
  assert.match(since, /^\| shared \| 8 min \| [^|]+ \| - \| - \| 5757 \| 0 \|$/m);
  assert.equal(since.split("\n").filter((line) => /^\| (#\d+|shared) /.test(line)).length, 3, since);
  assert.match(since, /main conversation is counted by whole UTC days/i);
  assert.doesNotMatch(asked, /whole UTC days/i);
});

test("an overview cell says how many runs its sum lacks, and Codex time stands beside it", { timeout: 120000 }, (t) => {
  const { p, state } = setup(t);
  C.addRows(state, C.agentRow({ tokens: C.tokens(301, 302) }), C.agentRow({ agentId: "bbb", seconds: null }),
    { kind: "codex", story: 1, seconds: 120, tokens: { total: 999 }, at: new Date().toISOString() },
    { kind: "check", for: 1, sha: "abc", status: "green", seconds: 780, at: new Date().toISOString() });
  assert.match(C.runs(p.main, "--since", "7d"),
    /^\| #1 \| 1 min \(without 1 run\) \| - \| 2 min \| 13 min \| 301 \(without 1 run\) \| 302 \(without 1 run\) \|$/m);
});

test("a Claude Code entry of its own (<synthetic>) is no answer: no time, no tokens", { timeout: 120000 }, (t) => {
  const { p, state, record } = setup(t);
  const entry = JSON.parse(record.answerLine(3601, "own", { output: 512 }));
  entry.message.model = "<synthetic>";
  record.user(1); record.answer(2, "a", { output: 101 });
  record.add(`${JSON.stringify(entry)}\n`);
  C.runs(p.main);
  const main = C.rows(state).filter((row) => row.kind === "main");
  assert.deepEqual(main.map((row) => [row.answers, row.seconds, row.tokens.output]), [[1, 1, 101]]);
});

test("built in the main conversation counts it first: no run had to read it before", { timeout: 120000 }, (t) => {
  const { p, state, record } = setup(t);
  record.user(1); record.answer(2, "a", { output: 101 }, "trickster story show 1");
  const done = C.cli(p.main, ["story", "fact", "1", "built", "--force", "built here"], { CLAUDE_CODE_SESSION_ID: "chat" });
  assert.equal(done.status, 0, done.stderr);
  assert.match(fs.readFileSync(path.join(state, "untold-facts-chat.jsonl"), "utf8"), /built in \d+ s/);
});

test("a check has no tokens by nature: it shows - and is missing only when its time is", { timeout: 120000 }, (t) => {
  const { p, state } = setup(t);
  const check = { kind: "check", for: 1, sha: "abc", lanes: ["unit"], status: "green", seconds: 780, at: new Date().toISOString() };
  C.addRows(state, C.agentRow({ tokens: C.tokens(301, 302) }), check);
  const out = C.runs(p.main, "--story", "1");
  assert.match(out, /\| check subtotal \| 13 min \| - \| - \| - \| - \|/);
  assert.doesNotMatch(out, /without \d+ run/);
  const { tokenLine } = require("../../scripts/lib/cost");
  const ctx = { config: { work: { profiles: { normal: { runTokens: "on" } } } } };
  assert.equal(tokenLine(ctx, [check]), "");
  assert.doesNotMatch(tokenLine(ctx, [{ kind: "agent", tokens: C.tokens(301, 302) }, check]), /without/);
});

test("Total used is a column only beside a Codex row, and - for the others", { timeout: 120000 }, (t) => {
  const { p, state } = setup(t);
  C.addRows(state, C.agentRow({ tokens: C.tokens(301, 302) }));
  assert.doesNotMatch(C.runs(p.main, "--story", "1"), /Total used/);
  C.addRows(state, { kind: "codex", story: 1, seconds: 120, tokens: { total: 999 }, at: new Date().toISOString() });
  const out = C.runs(p.main, "--story", "1");
  assert.match(out, /Total used/);
  assert.match(out, /^\| agent builder aaa \| 1 min \| 0 \| 301 \| 302 \| 0 \| - \|$/m);
});

test("a command asking runs for two stories names both, so its answer is shared", () => {
  const { storiesOf } = require("../../scripts/lib/cost-commands");
  assert.deepEqual(storiesOf("trickster runs --story 1 2 --since 7d"), [1, 2]);
  assert.deepEqual(storiesOf("trickster runs --story 1 --since 7d"), [1]);
});

test("a line over the limit is dropped while reading, and the read position still passes it", { timeout: 120000 }, (t) => {
  const { p, state, record } = setup(t);
  const { lines } = require("../../scripts/lib/transcript");
  const file = path.join(p.dir, "long é.jsonl"), long = "é".repeat(2 * 1024 * 1024);
  fs.writeFileSync(file, ["one", long, "two", long].join("\n"));
  const dropped = [];
  assert.deepEqual([...lines(file, { max: 1024 * 1024, dropped: (bytes) => dropped.push(bytes) })], ["one", "two"]);
  assert.deepEqual(dropped, [Buffer.byteLength(long)]);
  const huge = JSON.parse(record.answerLine(4, "huge", { output: 512 }));
  huge.pad = "x".repeat(5 * 1024 * 1024);
  record.user(1); record.answer(2, "a", { output: 101 });
  record.add(`${JSON.stringify(huge)}\n`);
  C.runs(p.main);
  assert.equal(C.mainSum(state, null), 101);
  const { sessions } = JSON.parse(fs.readFileSync(path.join(state, "main-read.json"), "utf8"));
  assert.equal(Object.values(sessions)[0].end, fs.statSync(record.file).size);
});


test("a count that fails stops neither `runs` nor a built fact", { timeout: 120000 }, (t) => {
  const { p, state, record } = setup(t);
  record.user(1); record.answer(2, "a", { output: 101 }, "trickster story show 1");
  fs.mkdirSync(path.join(state, "main-read.json"), { recursive: true }); // the read position cannot be written
  const counted = C.cli(p.main, ["runs", "--since", "7d"]);
  assert.equal(counted.status, 0, counted.stderr);
  assert.match(counted.stderr, /not measured/);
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
