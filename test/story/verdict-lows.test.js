// #1151 value 5 (before it #1008): the flag's own rules for a reviewer's low. Each low is a `low` fact now, never a
// punch-list note; the numbering and the answers are test/story/lows.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { gating } = require("../helpers/review-gate");
const { command } = require("../helpers/verdict-command");
const { reviewed } = require("../helpers/lows");

const LOWS = ["scripts/cart.js: total is not rounded", "scripts/badge.js: stale badge"];

test("a refused verdict records none of its lows, and the accepted one records them", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const done = command(p, "card-reviewer", "card-1", ["APPROVED", "--sha", "a".repeat(40), "--low", LOWS[0]]);
  assert.notEqual(done.status, 0, p.out(done));
  assert.match(p.out(done), new RegExp(p.head().slice(0, 9))); // judge's own refusal, not the flag's
  assert.deepEqual(p.lows(), []);
  assert.equal(p.say([LOWS[0]]).status, 0);
  assert.equal(p.lows().length, 1);
});

test("a low holding a pipe, ampersands, control and bidi characters keeps its text, the odd characters stripped", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const done = p.say(["scripts/cart.js: a | b && c\u202e\u0007\u2066 text"]);
  assert.equal(done.status, 0, p.out(done));
  assert.equal(p.verdicts().length, 1);
  assert.equal(p.lows().length, 1);
  assert.ok(p.lows()[0].text.endsWith("a | b && c text"), p.lows()[0].text);
});

test("a malformed --low or --risk is refused before the verdict is recorded: no fact of either", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  const bad = ["/etc/passwd: absolute", "C:/temp/a.js: a drive", "src/../../a.js: up and out", "src\\a.js: backslashes", "my file.js: a space", "no file here", "src/a.js: two\nlines"];
  for (const low of bad) {
    const done = p.say([LOWS[1], low]);
    assert.notEqual(done.status, 0, `${low}: ${p.out(done)}`);
    assert.match(p.out(done), /--low\b/);
  }
  const risk = p.say([], ["no file here"]);
  assert.notEqual(risk.status, 0, p.out(risk));
  assert.doesNotMatch(p.out(risk), /unknown or empty flag/);
  assert.equal(p.verdicts().length, 0);
  assert.deepEqual(p.lows(), []);
});

test("#1490: a low answered as an idea keeps its file on the story", { timeout: 240000 }, (t) => {
  const p = reviewed(t);
  assert.equal(p.say([LOWS[0]]).status, 0);
  const done = p.low("1.1", "idea");
  assert.equal(done.status, 0, p.out(done));
  const { items } = require("../../scripts/story/store").openStore(p.main).read();
  assert.deepEqual(items.find((one) => one.from === 1)?.files, ["scripts/cart.js"]);
});

test("a card naming another clone's story records no low", { timeout: 240000 }, (t) => {
  const p = gating(t);
  p.cloneLetter();
  // no hook starts an agent on another clone's ref, so the card is the agent's own earlier fact
  require("../../scripts/story/facts").appendFact(path.join(p.state, "facts.jsonl"), { story: "b-1", kind: "agent-started", by: "hook", data: { agentId: "card-1", role: "card-reviewer" } });
  const done = command(p, "card-reviewer", "card-1", ["APPROVED", "--sha", p.head(), "--low", LOWS[0]]);
  assert.doesNotMatch(`${done.stdout}${done.stderr}`, /unknown or empty flag/);
  assert.equal(p.allFacts().filter((one) => one.kind === "low").length, 0);
});
