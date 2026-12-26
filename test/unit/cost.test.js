// #1247 rules (docs/specs/lowest-cost.md, values 1, 2, 3 and 5): which command names a story, the time of an answer,
// overlapping times never added, and the tokens setting. Through `runs` on made-up session records.
const test = require("node:test");
const assert = require("node:assert/strict");
const { projectTemplate, minimalConfig } = require("../helpers/project");
const C = require("../helpers/cost");

const template = projectTemplate({ config: minimalConfig({ branches: { base: "main" } }) });
test.after(() => { try { template.check(); } finally { template.dispose(); } });

function setup(t, count = 40) {
  const p = template.copy(t);
  const home = C.claudeHome(t);
  return { p, home, state: C.stories(p.main, count) };
}
/** one answer per command, the n-th writing 101+n tokens; → the story each got (null: shared) */
function counted(t, commands) {
  const s = setup(t);
  const record = C.session(s.home, s.p.main);
  commands.forEach((command, i) => { record.user(i * 2 + 1); record.answer(i * 2 + 2, `m${i}`, { output: 101 + i }, command); });
  C.runs(s.p.main);
  const rows = C.rows(s.state).filter((row) => row.kind === "main");
  const got = {};
  for (const row of rows) got[row.story ?? "shared"] = (got[row.story ?? "shared"] || 0) + row.tokens.output;
  return got;
}

test("each listed command names its story", { timeout: 120000 }, (t) => {
  const commands = ["trickster check --no-post --story 1", "trickster story show 2", "trickster story set 3 kind other", "trickster story log 4 x",
    "trickster story done 5", "trickster story spec-ready 6", "trickster story can-start 7", "trickster tests run test/a.test.js --story 8", "trickster story fact 9 built",
    "trickster story step add 10 more", "trickster story card save 11", "trickster story card show 12", "trickster story card brief 13",
    "trickster story handoff write 14", "trickster story handoff show 15", "trickster worktree add 16", "trickster worktree remove 17",
    "trickster codex run 18", "trickster codex collect 19", "trickster next 20"];
  assert.deepEqual(counted(t, commands), Object.fromEntries(commands.map((_, i) => [i + 1, 101 + i])));
});

test("a pull request number is no story, and neither is a command naming none or two", { timeout: 120000 }, (t) => {
  const got = counted(t, ["trickster merge 21", "trickster story list", "trickster story show 22 && trickster next 23", "gh pr view 24", "trickster story show 25 && trickster story log 25 x"]);
  assert.deepEqual(got, { shared: 101 + 102 + 103 + 104, 25: 105 });
});

test("the time of an answer runs from the last user entry to its last line, never below 0", { timeout: 120000 }, (t) => {
  const s = setup(t, 2);
  const record = C.session(s.home, s.p.main);
  record.user(10);
  record.answer(40, "m1", { output: 101 });
  record.answer(100, "m1", { output: 101 }, "trickster story show 1");
  record.user(500);
  record.answer(450, "m2", { output: 102 }, "trickster story show 2");
  C.runs(s.p.main);
  const seconds = (story) => C.rows(s.state).filter((row) => row.kind === "main" && row.story === story).reduce((sum, row) => sum + row.seconds, 0);
  assert.equal(seconds(1), 90);
  assert.equal(seconds(2), 0);
});

test("agent, main conversation and check time overlap: they are never added together", { timeout: 120000 }, (t) => {
  const s = setup(t, 1);
  const record = C.session(s.home, s.p.main);
  record.user(1); record.answer(661, "m1", { output: 101 }, "trickster story show 1");
  C.addRows(s.state, C.agentRow({ seconds: 420 }), { kind: "check", for: 1, sha: "abc", lanes: ["unit"], status: "green", seconds: 780, at: new Date().toISOString() });
  const out = C.runs(s.p.main, "--story", "1");
  for (const own of [7, 11, 13]) assert.match(out, new RegExp(`\\b${own} min\\b`));
  for (const sum of [18, 20, 24, 31]) assert.doesNotMatch(out, new RegExp(`\\b${sum} min\\b`));
});

test("runTokens is a question under Messages and clean-up, off until the user says so", { timeout: 120000 }, (t) => {
  const { QUESTIONS } = require("../../scripts/settings/ready-table");
  const question = QUESTIONS.find((one) => one.id === "runTokens" || one.knobs.includes("runTokens"));
  assert.ok(question, "the question is in the table");
  assert.equal(question.topic, "messages");
  assert.equal(question.question, "Should these lines also show tokens?");
  assert.deepEqual(question.options.map((one) => one.value[0]).sort(), ["off", "on"]);
  const p = template.copy(t);
  const config = require("../../scripts/lib/config").loadConfig(p.main);
  assert.equal(require("../../scripts/lib/workflow-mode").profileOf(p.main, config).runTokens, "off");
});
