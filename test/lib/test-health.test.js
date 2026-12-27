// #704 (docs/specs/test-health.md, part A): the journey through a real `node --test` lane: red then green unchanged is
// flaky, three slow runs are slow, each lands as an idea of its file and kind; plus when a finding is filed again.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/test-health");
const { check, put } = require("../helpers/lanes");
const { A, B, green, red, finding, found, ideas, notes, notesFor, records, report, slow } = H;
const LONG = { timeout: 300000 };

// red the first time, green after: the marker is ignored by git, so the content is the same
const FLAKY = `const fs = require("node:fs");
require("node:test")("a", () => { const seen = fs.existsSync(".trickster-count-flag"); fs.writeFileSync(".trickster-count-flag", ""); require("node:assert").ok(seen); });\n`;
const QUICK = "require('node:test')('b', () => {});\n";
const SLOW = "require('node:test')('b', () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1200); });\n";

test("a node lane: a flaky file is filed as one idea, a slow file as another after 3 runs", LONG, (t) => {
  const lane = { name: "T", command: `"${process.execPath}" --test ${A} ${B}`, files: ["test/**"], cache: false };
  const p = H.lanesProject(t, lane, { [A]: FLAKY, [B]: QUICK }, { tests: { slowFileSeconds: 1 } });

  const first = red(check(p));
  assert.deepEqual(finding(first, A, "flaky"), [], "red alone is not flaky");
  assert.deepEqual(ideas(p), []);

  const second = green(check(p));
  assert.equal(finding(second, A, "flaky").length, 1, H.output(second));
  const [idea] = found(p);
  assert.equal(idea.title, `flaky: ${A}`);
  assert.equal(idea.stage, "inbox");
  assert.match(idea.details, /flaky/i);
  assert.deepEqual(records(p, A).map((one) => one.ok), [false, true]);

  const third = green(check(p));
  assert.deepEqual(finding(third, A, "flaky"), [], "reported once");
  assert.equal(found(p).length, 1);

  H.commit(p, { [B]: SLOW });
  green(check(p, ["--lane", "T"]));
  green(check(p, ["--lane", "T"]));
  assert.equal(found(p).length, 1, "2 slow runs are not enough");
  const slowRun = green(check(p, ["--lane", "T"], { env: { ...process.env, TRICKSTER_AGENT: "builder" } }));
  assert.equal(finding(slowRun, B, "slow").length, 1, H.output(slowRun));
  assert.deepEqual(found(p).map((one) => one.title), [`flaky: ${A}`, `slow: ${B}`]);
  assert.match(found(p)[1].details, /slow.*\d/i, "the evidence: runs, times");
});

/** NODE_OPTIONS that make a check run `days` from now */
function later(p, days) {
  const file = path.join(p.dir, "later.js");
  fs.writeFileSync(file, `const Real = Date; const add = ${days} * 86400000;
global.Date = class extends Real { constructor(...args) { if (args.length) super(...args); else super(Real.now() + add); } static now() { return Real.now() + add; } };\n`);
  return { NODE_OPTIONS: `--require "${file.replace(/\\/g, "/")}"` };
}

test("a reported finding is not noted again for 30 days", LONG, (t) => {
  const p = H.junitProject(t);
  for (let run = 0; run < 3; run += 1) green(report(p, slow()));
  const soon = green(report(p, slow(), { env: later(p, 29) }));
  assert.deepEqual(finding(soon, A, "slow"), []);
  assert.equal(notesFor(found(p), A).length, 1);
  const after = green(report(p, slow(), { env: later(p, 31) }));
  assert.equal(finding(after, A, "slow").length, 1, H.output(after));
  assert.equal(notesFor(found(p), A).length, 1, "the same flaky or slow file reported twice stays one idea");
});

test("an ended idea is followed by a new one at the next report, never for a finding already reported", LONG, (t) => {
  const p = H.junitProject(t);
  for (let run = 0; run < 3; run += 1) green(report(p, slow()));
  const [old] = found(p);
  H.close(p, old.id);
  const known = green(report(p, slow()));
  assert.deepEqual(finding(known, A, "slow"), []);
  assert.equal(found(p).length, 1, "no new idea for a reported finding");
  green(report(p, slow(), { env: later(p, 31) }));
  assert.equal(found(p).length, 2, JSON.stringify(ideas(p)));
});

test("a note that could not be written leaves the check green, says so once and is written by a later check", LONG, (t) => {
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
  assert.equal(notesFor(found(p), A).length, 1);
});
