// #704 (docs/specs/test-health.md, part A): the journey through a real `node --test` lane: red then green unchanged is
// flaky, three slow runs are slow, both land as notes of one punch list; plus when a finding is noted again.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/test-health");
const { check, put } = require("../helpers/lanes");
const { A, B, green, red, finding, punch, punchLists, notes, notesFor, records, report, slow } = H;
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
  assert.notEqual(list.level, "main", "an ordinary story: no cap on main stories applies");
  assert.notEqual(list.stage, "inbox", "already accepted");
  assert.ok(!list.expiresAt, `never expires: ${list.expiresAt}`);
  assert.equal(notes(list).length, 1, JSON.stringify(list.log));
  assert.match(notesFor(list, A)[0].text, /flaky/i);
  assert.deepEqual(list.steps || [], [], "a finding is a note, never a step");
  assert.deepEqual(records(p, A).map((one) => one.ok), [false, true]);

  const third = green(check(p));
  assert.deepEqual(finding(third, A, "flaky"), [], "reported once");
  assert.equal(notes(punch(p)).length, 1);

  H.commit(p, { [B]: SLOW });
  green(check(p, ["--lane", "T"]));
  green(check(p, ["--lane", "T"]));
  assert.equal(notes(punch(p)).length, 1, "2 slow runs are not enough");
  const slowRun = green(check(p, ["--lane", "T"], { env: { ...process.env, TRICKSTER_AGENT: "builder" } }));
  assert.equal(finding(slowRun, B, "slow").length, 1, H.output(slowRun));
  const both = punch(p);
  assert.equal(both.id, list.id, "the same story");
  assert.equal(notes(both).length, 2, JSON.stringify(both.log));
  assert.deepEqual(both.steps || [], []);
  const [note] = notesFor(both, B);
  assert.match(note.text, /slow/i);
  assert.match(note.text, /\d/, "the evidence: runs, times");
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
  assert.equal(notesFor(punch(p), A).length, 1);
  const after = green(report(p, slow(), { env: later(p, 31) }));
  assert.equal(finding(after, A, "slow").length, 1, H.output(after));
  assert.equal(notesFor(punch(p), A).length, 2, "noted again after 30 days");
});

test("a done punch list is followed by a new one at the next finding, never for a finding already reported", LONG, (t) => {
  const p = H.junitProject(t);
  for (let run = 0; run < 3; run += 1) green(report(p, slow()));
  const old = punch(p);
  H.close(p, old.id);
  const known = green(report(p, slow()));
  assert.deepEqual(finding(known, A, "slow"), []);
  assert.equal(punch(p).id, old.id, "no new list for a reported finding");
  for (let run = 0; run < 3; run += 1) green(report(p, slow(B)));
  const next = punchLists(p).filter((one) => one.id !== old.id);
  assert.equal(next.length, 1, JSON.stringify(punchLists(p)));
  assert.equal(notesFor(next[0], B).length, 1);
  assert.equal(notesFor(next[0], A).length, 0);
  assert.equal(notesFor(punchLists(p).find((one) => one.id === old.id), B).length, 0, "the done one is left alone");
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
  assert.equal(notesFor(punch(p), A).length, 1);
});
