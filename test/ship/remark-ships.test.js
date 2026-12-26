// #1293: a builder's remark ships, an open problem (`open: <what>`) does not; #1264: a later ship sends the changed PR
// text, never over one edited on GitHub.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { world } = require("../helpers/next-step");
const { shipping, read, put } = require("../helpers/ship");
const { keep } = require("../../scripts/hooks/agents-entry");
const { templateSet } = require("../helpers/project");

const template = templateSet();
test.after(() => template.dispose());

const T = { timeout: 240000 };
const report = (p, first, ...lines) => [`${first}: built`, ...lines, "Processes left: none", `fact: built branch=feature/x commit=${p.head()}`].join("\n");
async function ends(p, ...said) {
  const one = p.agent("builder");
  assert.equal(one.start().status, 0);
  one.stop(report(p, ...said));
  await p.settle();
}

test("a builder's remark with open: none ships by itself", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff();
  await ends(p, "DONE_WITH_CONCERNS", "not run on Windows", "open: none");
  assert.equal(p.rows().length, 1);
});

test("an open problem stops the ship, also after a first line DONE", T, async (t) => {
  const p = world(t);
  p.work("two"); p.handoff();
  await ends(p, "DONE", "open: the card's step 2 is not done");
  assert.equal(p.rows().length, 0);
  assert.match(p.next(), /"A change" \(#1\).*concerns/i);
});

test("an older report with concerns and no open: line ships when its end check is green", T, async (t) => {
  const p = world(t, { profile: { builderCheck: "new" } });
  p.work("two"); p.handoff();
  p.row({ kind: "check", story: "1", sha: p.head(), status: "green" });
  await ends(p, "DONE_WITH_CONCERNS");
  assert.equal(p.rows().length, 1);
});

test("the open: line of a hand-back is kept for the agent's stop", T, () => {
  const entry = {};
  keep(entry, { agent_id: "a1", tool_input: { message: "DONE: built\nopen: a red lane\nmore words\nfact: built branch=feature/x commit=abcdef1" } });
  assert.deepEqual(entry.lines, ["open: a red lane", "fact: built branch=feature/x commit=abcdef1"]);
});

/** shipped once, then a new commit and a new body file, shipped again → { pr, run } */
function reshipped(t, onGithub) {
  const p = shipping(t, { template });
  const ship = () => { const run = p.run("ship", p.args); assert.equal(run.status, 0, run.stderr); return run; };
  p.commit("A/input.txt", "two"); ship();
  if (onGithub) put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => ({ ...pr, body: onGithub }))));
  p.commit("A/input.txt", "three");
  fs.writeFileSync(p.body, "## Changes\nA newer text.\n");
  const run = ship();
  return { pr: read(p.file)[0], run };
}

test("a later ship with a changed body file updates the pull request's text", T, (t) => {
  assert.match(reshipped(t).pr.body, /A newer text/);
});

test("a later ship keeps a text edited on GitHub and says so", T, (t) => {
  const { pr, run } = reshipped(t, "Edited by a person.");
  assert.equal(pr.body, "Edited by a person.");
  assert.match(run.stdout, /PR 1: .*kept/);
});
