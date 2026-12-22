// #1025, what records nothing: real CLI, store, judge and gates; only Codex is a fake Node script. No reviewer agent starts.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { answer, say, fixture } = require("../helpers/codex-reviews");

for (const text of ["", "APPROVED", "garbage", `${answer()}\n${answer()}`, `explanation\n${answer()}`,
  answer("CHANGES"), answer("APPROVED", { findings: ["src/value.js:1 problem"] }), answer("APPROVED", { sha: "a".repeat(40) }),
  answer("APPROVED", { lows: ["bad low"] })]) test(`unreadable or contradictory answer records nothing: ${text.slice(0, 35)}`, { timeout: 120000 }, (t) => {
  const p = fixture(t); p.fake(text); const done = p.run("--role", "card");
  assert.notEqual(done.status, 0, say(done)); assert.match(say(done), /answer|block|CHANGES|findings|low/i);
  assert.equal(p.facts().length, 0); assert.equal(p.facts("approved").length, 0);
});

test("a failed run and a timeout record nothing, even with a valid answer file", { timeout: 120000 }, (t) => {
  const p = fixture(t); p.fake(answer(), "process.exitCode = 7;");
  assert.notEqual(p.run("--role", "card").status, 0); assert.equal(p.facts().length, 0);
  assert.deepEqual(p.leftovers(), [], "the review folder is gone after a failed run");
  const killer = path.join(p.dir, "fake-kill.js");
  fs.writeFileSync(killer, "exports.waitMs = 1000; exports.kill = pid => { try { process.kill(pid); } catch {} return [pid]; };\n");
  p.env.TRICKSTER_TREE_KILL = killer;
  const file = path.join(p.main, "trickster.config.json"), raw = JSON.parse(fs.readFileSync(file, "utf8"));
  raw.codex.timeoutMinutes = 0.02; fs.writeFileSync(file, JSON.stringify(raw));
  p.fake(answer(), "setTimeout(() => {}, 3000);");
  const done = p.run("--role", "card"); assert.notEqual(done.status, 0); assert.match(say(done), /timeout/i);
  assert.equal(p.facts().length, 0);
  assert.deepEqual(p.leftovers(), [], "the review folder is gone after a timeout");
});

test("a head moved during the run, or a role disabled mid-run, records nothing", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  p.fake(answer(), `cp.execFileSync('git', ['commit', '--allow-empty', '-qm', 'moved'], {cwd: ${JSON.stringify(p.wt)}});`);
  assert.notEqual(p.run("--role", "card").status, 0); assert.equal(p.facts().length, 0);
  p.fake(answer(), `const file = ${JSON.stringify(path.join(p.main, "trickster.config.json"))}; const raw = JSON.parse(fs.readFileSync(file)); raw.work.profiles.normal.codexReviews = []; fs.writeFileSync(file, JSON.stringify(raw));`);
  const done = p.run("--role", "card"); assert.notEqual(done.status, 0); assert.match(say(done), /codexReviews/);
  assert.equal(p.facts().length, 0);
});

