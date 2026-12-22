// #1151 part C (docs/specs/board-keeps-itself.md values 12 to 14 and 16, journey lows): every low is its own numbered fact
// and is answered once; punch lists take no note. Choice of these tests (the spec fixes the command): the id is
// `<story>.<n>`, read from the printed `story low 1.<n>`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { reviewed } = require("../helpers/lows");
const { pile, open, ago } = require("../helpers/triage-pass");

const long = (n) => { const start = `src/f${n}.js: finding ${n} `; return start + "é".repeat(200 - start.length); };
const head = (p) => gitIn(p.wt, "rev-parse", "HEAD").trim();
const items = (p) => JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).items;

test("ten long lows and a risk are each recorded whole and numbered, and a second verdict adds only the missing one", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const ten = Array.from({ length: 10 }, (_, at) => long(at));
  const risk = "src/risk.js: the answer file can be lost";
  const done = p.say(ten, [risk]);
  assert.equal(done.status, 0, p.out(done));
  assert.equal(p.lows().length, 11, JSON.stringify(p.lows()));
  for (const [at, one] of ten.entries()) assert.ok(p.lows().some((low) => low.file === `src/f${at}.js` && one.endsWith(low.text) && low.text.includes("é".repeat(150)) && !low.risk && low.sha === head(p)), `low ${at} is whole`);
  assert.deepEqual(p.lows().filter((low) => low.risk).map((low) => low.file), ["src/risk.js"]);
  for (let n = 1; n <= 11; n += 1) assert.match(done.stdout, new RegExp(`story low 1\\.${n}\\b`));
  const again = p.say([...ten.slice(1), "src/new.js: a new one"], [risk]); // the verdict itself is a duplicate
  assert.equal(again.status, 0, p.out(again));
  assert.equal(p.lows().length, 12);
  assert.match(again.stdout, /story low 1\.12\b/);
});

test("each low takes one answer: fixed, drop or a story; a second, a dropped risk, a bare drop and a subagent are refused", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  assert.equal(p.story(["track", "add", "Cart", "1", "--direction", "go"]).status, 0);
  const lows = ["src/a.js: one", "src/b.js: two", "src/c.js: three"];
  assert.equal(p.say(lows, ["src/d.js: loses data"]).status, 0);
  p.fix();
  const fixed = p.low("1.1", `fixed ${head(p)}`);
  assert.equal(fixed.status, 0, p.out(fixed));
  for (const [id, answer, env] of [["1.1", "drop twice"], ["1.2", "drop"], ["1.4", "drop not worth it"], ["1.2", "drop not worth it", { TRICKSTER_AGENT: "builder" }]]) {
    const refused = p.low(id, answer, env);
    assert.notEqual(refused.status, 0, `${id} ${answer}: ${p.out(refused)}`);
  }
  assert.equal(p.answers().length, 1);
  assert.equal(p.low("1.2", "drop not worth it").status, 0);
  const known = items(p).map((item) => item.id);
  const filed = p.low("1.3", "story");
  assert.equal(filed.status, 0, p.out(filed));
  const made = items(p).filter((item) => !known.includes(item.id));
  assert.equal(made.length, 1);
  assert.ok(!made[0].inbox && JSON.stringify(made[0]).includes("src/c.js"), JSON.stringify(made[0]));
  const plan = require("../../scripts/story/tracks").readPlan(p.state);
  assert.ok(plan.tracks.find((track) => track.name === "Cart").stories.includes(made[0].id), "in the same track");
  assert.equal(p.answers().length, 3);
  assert.equal(p.say(lows).status, 0); // value 12: a repeat is new only after `fixed`
  assert.deepEqual(p.lows().map((low) => low.file).slice(4), ["src/a.js"]);
});

test("fixed needs a later commit of the branch, and a low reported after a fix is dropped or filed unless it is a risk", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const old = head(p);
  p.fix();
  assert.equal(p.say(["src/a.js: one"]).status, 0);
  const reported = head(p);
  gitIn(p.wt, "checkout", "-q", "-b", "side");
  p.commit("A/side.txt", "side");
  const side = head(p);
  gitIn(p.wt, "checkout", "-q", "feature/x");
  const foreign = p.low("1.1", `fixed ${side}`);
  assert.notEqual(foreign.status, 0, p.out(foreign));
  gitIn(p.wt, "merge", "-q", "--no-ff", "-m", "merge side", "side");
  for (const sha of [old, reported, head(p)]) { // before the low, its own sha, a merge commit
    const refused = p.low("1.1", `fixed ${sha}`);
    assert.notEqual(refused.status, 0, `${sha}: ${p.out(refused)}`);
  }
  p.fix();
  const done = p.low("1.1", `fixed ${head(p)}`);
  assert.equal(done.status, 0, p.out(done));
  assert.equal(p.say(["src/b.js: two"], ["src/c.js: a risk"]).status, 0);
  p.fix();
  const again = p.low("1.2", `fixed ${head(p)}`);
  assert.notEqual(again.status, 0, p.out(again));
  const risk = p.low("1.3", `fixed ${head(p)}`);
  assert.equal(risk.status, 0, p.out(risk));
});

test("punch lists end: a note is refused for everyone, the slow-test list still takes one, and an old round with notes is skipped", { timeout: 120000 }, (t) => {
  const note = { at: ago(9), by: "claude", type: "note", kind: "report", text: "src/cart.js: rounds wrong" };
  const p = pile(t, [open(50, { title: "Punch list: Cart", log: [note] }), open(51, { title: "Punch list: tests", details: "Slow and flaky test files.", log: [] })]);
  const refused = p.cli(["log", "50", "--kind", "note", "src/badge.js: typed by hand"]);
  assert.notEqual(refused.status, 0, refused.stdout);
  assert.equal(p.item(50).log.length, 1);
  assert.equal(p.cli(["log", "51", "--kind", "note", "test/x.test.js: slow"]).status, 0);
  fs.writeFileSync(path.join(p.state, "triage-pass.json"), JSON.stringify({ version: 1, file: "old.txt", packed: [{ id: 50, notes: [1] }],
    lastApply: { "notes:50:1": { list: 50, notes: [1], by: "outdated" } } }));
  const before = p.raw();
  for (const run of [p.check([{ id: 50, exit: "outdated", notes: [1] }]), p.tri("undo")]) {
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.equal(run.stdout.trim().split(/\r?\n/).length, 1, run.stdout);
    assert.match(run.stdout, /note[\s\S]*skip|skip[\s\S]*note/i);
  }
  assert.equal(p.raw(), before);
});
