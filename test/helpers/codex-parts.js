// #1283 part B: a done job for one part, with a later part's test file on the story's branch (test/codex/codex-collect-parts.test.js).
const assert = require("node:assert/strict");
const { put } = require("./lanes");
const { testCommand } = require("./codex");
const { cardText, BRIEF } = require("./card");
const { doneJob } = require("./codex-moved");

const LATER = "test/later-é.test.js";
const LINE = /left red for later parts: test\/later-é\.test\.js \(1 tests?\)/;
const T = { timeout: 180000 };
const red = (name) => `require('node:test')(${JSON.stringify(name)}, () => { throw new Error('not built'); });\n`;
const laneOf = (name, command) => ({ name, command, files: ["test/**"] });
const card = (p, file, column) => require("../../scripts/story/cards").saveCard(p.store.dir, 1,
  cardText({ brief: [["Goal", "Part one."], ...BRIEF.slice(1)], steps: [["The value", file, column]], risk: [] }));

/**
 * `later`: the later part's test file, committed on the story's branch before `run`; `base`: files main has too;
 * `file`/`column`: the card's File and Test cells; `ci`: the base's prGate.ci (null: not set)
 */
function partJob(t, { later = red("later"), base = {}, file = "`value.js`", column = "`test/value.test.js`", ci = "github", lanes, check, approve = [] } = {}) {
  const extra = { ...(ci ? { prGate: { ci, requiredChecks: ["check (ubuntu-latest)"] } } : {}), ...(lanes ? { lanes } : {}), ...(check ? { work: { profiles: { normal: { builderCheck: check } } } } : {}) };
  return doneJob(t, "dirty", (p) => {
    for (const [name, text] of Object.entries({ "helper.js": "module.exports = 1;\n", ...base })) put(p.main, name, text);
    p.git("add", "-A"); p.git("commit", "-qm", "base files"); p.git("branch", "-f", "feature/a-1-value", "HEAD");
    p.advance((dir) => put(dir, LATER, later));
    card(p, file, column);
    const approvals = require("../../scripts/lanes/approval");
    for (const command of [testCommand("test/value.test.js"), ...approve]) approvals.record(p.trust, command);
  }, extra);
}

function taken(p) {
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(p.job().state, "collected");
  assert.equal(p.tip(), p.job().head, "the branch is at the collected commit");
  return run;
}
/** red as today: the branch untouched, the job red, nothing printed as left */
function kept(p) {
  const tip = p.tip(), run = p.collect();
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /Final tests failed/);
  assert.doesNotMatch(run.stdout, /left red/);
  assert.equal(p.tip(), tip, "the branch did not move");
  assert.equal(p.job().state, "red");
  return run;
}
const facts = (p, kind) => require("../../scripts/story/facts").readFacts(p.store.factsFile).facts.filter((one) => one.kind === kind);

module.exports = { LATER, LINE, T, red, laneOf, card, partJob, taken, kept, facts };
