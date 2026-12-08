// #704 (docs/specs/test-health.md, part A): the journey through a real `node --test` lane: red then green unchanged is
// flaky, three slow runs are slow, both land as steps of one punch list; plus what a finding step goes through later.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/test-health");
const { check, put } = require("../helpers/lanes");
const { A, B, green, red, finding, punch, punchLists, stepsFor, records, report, slow, story, storyText } = H;
const LONG = { timeout: 300000 };

// red the first time, green after: the marker is ignored by git, so the content is the same
const FLAKY = `const fs = require("node:fs");
require("node:test")("a", () => { const seen = fs.existsSync(".trickster-count-flag"); fs.writeFileSync(".trickster-count-flag", ""); require("node:assert").ok(seen); });\n`;
const QUICK = "require('node:test')('b', () => {});\n";
const SLOW = "require('node:test')('b', () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1200); });\n";

test("a node lane: a flaky file opens the punch list once, a slow file joins it after 3 runs", LONG, (t) => {
  const lane = { name: "T", command: `"${process.execPath}" --test ${A} ${B}`, files: ["test/**"], cache: false };
  const p = H.lanesProject(t, lane, { [A]: FLAKY, [B]: QUICK }, { tests: { slowFileSeconds: 1 } });

  const first = red(check(p));
  assert.deepEqual(finding(first, A, "flaky"), [], "red alone is not flaky");
  assert.deepEqual(punchLists(p), []);

  const second = green(check(p));
  assert.equal(finding(second, A, "flaky").length, 1, H.output(second));
  const list = punch(p);
  assert.equal(list.level, "main", "one main story");
  assert.notEqual(list.stage, "inbox", "already accepted");
  assert.ok(!list.expiresAt, `never expires: ${list.expiresAt}`);
  assert.equal(list.steps.length, 1, JSON.stringify(list.steps));
  assert.match(stepsFor(list, A)[0].text, /flaky/i);
  assert.deepEqual(records(p, A).map((one) => one.ok), [false, true]);

  const third = green(check(p));
  assert.deepEqual(finding(third, A, "flaky"), [], "reported once");
  assert.equal(punch(p).steps.length, 1);

  H.commit(p, { [B]: SLOW });
  green(check(p, ["--lane", "T"]));
  green(check(p, ["--lane", "T"]));
  assert.equal(punch(p).steps.length, 1, "2 slow runs are not enough");
  const slowRun = green(check(p, ["--lane", "T"], { env: { ...process.env, TRICKSTER_AGENT: "builder" } }));
  assert.equal(finding(slowRun, B, "slow").length, 1, H.output(slowRun));
  const both = punch(p);
  assert.equal(both.id, list.id, "the same story");
  assert.equal(both.steps.length, 2, JSON.stringify(both.steps));
  const [step] = stepsFor(both, B);
  assert.match(step.text, /slow/i);
  assert.match(`${step.text} ${step.details || ""}`, /\d/, "the evidence: runs, times");
});

test("a finding with an open step gets a 'seen again' note, no second step and no new line", LONG, (t) => {
  const p = H.junitProject(t);
  for (let run = 0; run < 3; run += 1) green(report(p, slow()));
  assert.doesNotMatch(storyText(p), /seen again/i);
  const again = green(report(p, slow()));
  assert.deepEqual(finding(again, A, "slow"), []);
  assert.equal(punch(p).steps.length, 1);
  assert.match(storyText(p), /seen again/i);
});

/** NODE_OPTIONS that make a check run `days` from now */
function later(p, days) {
  const file = path.join(p.dir, "later.js");
  fs.writeFileSync(file, `const Real = Date; const add = ${days} * 86400000;
global.Date = class extends Real { constructor(...args) { if (args.length) super(...args); else super(Real.now() + add); } static now() { return Real.now() + add; } };\n`);
  return { NODE_OPTIONS: `--require "${file.replace(/\\/g, "/")}"` };
}

for (const [word, args] of [["ticked", (id) => ["step-done", `${id}`, "1"]], ["dropped", (id) => ["resolve", `${id}.1`, "wont-do", "--reason", "known"]]]) {
  test(`a finding whose step was ${word} is not added again for 30 days`, LONG, (t) => {
    const p = H.junitProject(t);
    for (let run = 0; run < 3; run += 1) green(report(p, slow()));
    story(p, ...args(punch(p).id));
    const soon = green(report(p, slow(), { env: later(p, 29) }));
    assert.deepEqual(finding(soon, A, "slow"), []);
    assert.equal(punch(p).steps.length, 1);
    green(report(p, slow(), { env: later(p, 31) }));
    assert.equal(punchLists(p).flatMap((one) => stepsFor(one, A)).length, 2, "added again after 30 days");
  });
}

test("a done punch list is followed by a new one at the next finding", LONG, (t) => {
  const p = H.junitProject(t);
  for (let run = 0; run < 3; run += 1) green(report(p, slow()));
  const old = punch(p);
  story(p, "step-done", `${old.id}`, "1");
  H.close(p, old.id);
  for (let run = 0; run < 3; run += 1) green(report(p, slow(B)));
  const next = punchLists(p).filter((one) => one.id !== old.id);
  assert.equal(next.length, 1, JSON.stringify(punchLists(p)));
  assert.equal(stepsFor(next[0], B).length, 1);
  assert.equal(stepsFor(punchLists(p).find((one) => one.id === old.id), B).length, 0, "the done one is left alone");
});

test("a step that could not be written leaves the check green, says so once and is written by a later check", LONG, (t) => {
  const p = H.junitProject(t);
  green(report(p, slow()));
  green(report(p, slow()));
  // a list a newer trickster wrote is never written over
  put(p.state, "stories.json", JSON.stringify({ version: 999, next: 1, items: [] }));
  const refused = green(report(p, slow()));
  assert.equal(H.lines(refused, /newer trickster/i).length, 1, H.output(refused));
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).version, 999);
  fs.rmSync(path.join(p.state, "stories.json"));
  green(report(p, slow()));
  assert.equal(stepsFor(punch(p), A).length, 1);
});
