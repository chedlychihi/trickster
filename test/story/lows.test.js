// #1151 part B (docs/specs/board-keeps-itself.md values 4 to 7, journey lows): a find in a file the story changes is a
// finding of the last batch; a find elsewhere (`--low`, `--risk`) is its own numbered fact, answered once: idea or drop.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { reviewed } = require("../helpers/lows");
const { command } = require("../helpers/verdict-command");

const long = (n) => { const start = `src/f${n}.js: finding ${n} `; return start + "é".repeat(200 - start.length); };
const items = (p) => JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).items;

test("ten long lows and a risk are each recorded whole and numbered, and a second verdict adds only the missing one", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const ten = Array.from({ length: 10 }, (_, at) => long(at));
  const risk = "src/risk.js: the answer file can be lost";
  const done = p.say(ten, [risk]);
  assert.equal(done.status, 0, p.out(done));
  assert.equal(p.lows().length, 11, JSON.stringify(p.lows()));
  for (const [at, one] of ten.entries()) assert.ok(p.lows().some((low) => low.file === `src/f${at}.js` && one.endsWith(low.text) && low.text.includes("é".repeat(150)) && !low.risk && low.sha === p.head()), `low ${at} is whole`);
  assert.deepEqual(p.lows().filter((low) => low.risk).map((low) => low.file), ["src/risk.js"]);
  for (let n = 1; n <= 11; n += 1) assert.match(done.stdout, new RegExp(`story low 1\\.${n}\\b`));
  const again = p.say([...ten.slice(1), "src/new.js: a new one"], [risk]); // the verdict itself is a duplicate
  assert.equal(again.status, 0, p.out(again));
  assert.equal(p.lows().length, 12);
  assert.match(again.stdout, /story low 1\.12\b/);
});

test("a low in a file the story changes is refused with either verdict: it is a finding of the last batch", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  p.fix(); // changes A/input.txt on the branch
  for (const verdict of ["APPROVED", "CHANGES"]) for (const flag of ["--low", "--risk"]) {
    const refused = command(p, "card-reviewer", "card-1", [verdict, "--sha", p.head(), "--low", "src/other.js: elsewhere", flag, "A/input.txt: rounds wrong"]);
    assert.notEqual(refused.status, 0, `${verdict} ${flag}: ${p.out(refused)}`);
    assert.match(p.out(refused), /A\/input\.txt[\s\S]*CHANGES/, "it names the file and says what to do");
  }
  assert.equal(p.verdicts().length, 0);
  assert.deepEqual(p.lows(), [], "nothing of a refused verdict is kept");
  assert.equal(p.say(["src/other.js: elsewhere"]).status, 0);
  assert.equal(p.lows().length, 1);
});

test("each low takes one answer: an idea or a drop with a reason; a second, a dropped risk, another word and a subagent are refused", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  assert.equal(p.say(["src/a.js: one", "src/b.js: two"], ["src/c.js: loses data"]).status, 0);
  const known = items(p).map((item) => item.id);
  const made = () => items(p).filter((item) => !known.includes(item.id));
  for (const [answer, env] of [["drop"], ["story"], ["later"], ["drop not worth it", { TRICKSTER_AGENT: "builder" }]]) {
    const refused = p.low("1.1", answer, env);
    assert.notEqual(refused.status, 0, `${answer}: ${p.out(refused)}`);
  }
  assert.notEqual(p.low("1.3", "drop not worth it").status, 0, "a risk is never dropped");
  assert.equal(p.answers().length, 0);
  assert.equal(p.low("1.1", "drop not worth it").status, 0);
  assert.deepEqual(made(), []);
  assert.notEqual(p.low("1.1", "idea").status, 0, "one answer only");
  for (const id of ["1.2", "1.3"]) assert.equal(p.low(id, "idea").status, 0, id);
  assert.deepEqual(made().map((item) => [item.inbox, item.from]), [[true, 1], [true, 1]], "ideas, never stories");
  assert.ok(JSON.stringify(made()[0]).includes("src/b.js: two"));
  assert.match(made()[1].title, /risk/i);
  assert.equal(p.answers().length, 3);
  assert.equal(p.say(["src/a.js: one"]).status, 0);
  assert.equal(p.lows().length, 3, "an answered low is not asked again");
});
