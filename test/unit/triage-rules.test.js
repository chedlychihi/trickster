// The triage pass's rules, part 1 (docs/specs/triage-pass.md values 3-6, 12, 14; story #713; Test plan "Rules" and journey
// triage-off). Read through the commands on a fixture list: what is untreated and due, the 150 line cut and its count, the
// order of the 20, text as text, the knob. The proofs: test/story/triage-proofs.test.js. The flows: test/journeys/triage-pass.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { pile, track, fresh, due, open, main, ids, ago } = require("../helpers/triage-pass");
const { expireIdeas } = require("../../scripts/story/findings");

const titled = (text) => [...new Set([...text.matchAll(/Pile Ω (\d+)/g)].map((one) => Number(one[1])))].sort((a, b) => a - b);

test("untreated: an open story in no track, under no main, not a main, snoozed, held or started is the pile", { timeout: 120000 }, (t) => {
  const items = [fresh(1), open(2), fresh(3), fresh(4, { parent: 10 }), main(10), fresh(6, { snoozeUntil: "2999-01-01" }),
    open(7, { hold: { reason: "waiting" } }), open(8, { link: { branch: "feature/s" } }), open(9, { doneAt: ago(1), resolution: { kind: "done", by: "you", at: ago(1) } })];
  const p = pile(t, items, { tracks: [track("alpha", { stories: [3] })], view: { branches: { "feature/s": { ahead: 2 } } } });
  assert.deepEqual(titled(p.pack().text), [1, 2]);
});

test("pack: a line per item with its first 200 characters, the stories it names with their state, the tracks and the mains; text stays text", { timeout: 120000 }, (t) => {
  const items = [fresh(5, { title: "Pile Ω 5 <b>bold</b> & \"q\"", details: `see #7 ${"d".repeat(300)}` }), open(7, { title: "Placed Ω 7" }), main(10)];
  const retired = track("gone", { name: "Gone Ω", retiredAt: ago(3) });
  const p = pile(t, items, { tracks: [track("alpha", { stories: [7] }), retired] });
  const { text } = p.pack();
  const line = text.split(/\r?\n/).find((one) => one.includes("Pile Ω 5"));
  assert.ok(line.includes('<b>bold</b> & "q"'), line);
  assert.ok(line.includes("d".repeat(190)) && !line.includes("d".repeat(201)), "the first 200 characters");
  assert.match(line, /#7[^\n]*todo/i);
  assert.ok(text.includes("alpha direction é") && text.includes("Main 10 ü"), "the active tracks' directions and the mains");
  assert.ok(!text.includes("Gone Ω"), "a retired track is left out");
});

test("pack: at most 150 lines, oldest first, and the rest is counted and waits", { timeout: 120000 }, (t) => {
  const p = pile(t, Array.from({ length: 160 }, (_, at) => fresh(at + 1)));
  const { text } = p.pack();
  assert.equal(text.split(/\r?\n/).filter((one) => /Pile Ω \d+/.test(one)).length, 150);
  assert.ok(titled(text).includes(150) && !titled(text).includes(151), "the oldest 150");
  assert.match(text, /\b10\b[^\n]*(more|wait|left|remain)/i);
});

test("check: the proof comes first, then the due ones oldest first; the list is at most 20 lines", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), due(2, 20), due(3, 40), fresh(4), open(99)]);
  p.prs([{ number: 12, title: "Fix the cart", files: [{ path: "src/cart.js" }] }]);
  p.cli(["set", "4", "--details", "src/cart.js rounds down"]);
  p.pack();
  const shown = p.check([{ id: 1, exit: "keep" }, { id: 2, exit: "keep" }, { id: 3, exit: "keep" }, { id: 4, exit: "close", proof: "built", pr: 12 }]);
  assert.deepEqual(ids(shown.stdout), [4, 3, 2]);
});

test("status: To triage counts the stories without a home and those to accept or close, only the parts over 0", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), fresh(2), due(3, 20), fresh(4, { parent: 10 }), main(10)], { tracks: [track("alpha", { stories: [3] })] });
  const done = p.cli(["status", "--no-file"]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /To triage: 2 without a home, 1 to accept or close(?!, \d+ notes)/);
  const quiet = pile(t, [fresh(1, { parent: 10 }), main(10)]).cli(["status", "--no-file"]);
  assert.doesNotMatch(quiet.stdout, /To triage/);
});

// --- the knob: on (default), ask, off -----------------------------------------------------------------------------

const knob = (triage) => ({ config: { work: { profiles: { normal: { triage } } } } });

test("triage ask: the homes are in the numbered list too, and check sets none", { timeout: 120000 }, (t) => {
  const p = pile(t, [fresh(1), open(99)], knob("ask"));
  p.pack();
  const shown = p.check([{ id: 1, exit: "home", track: "alpha" }]);
  assert.deepEqual(ids(shown.stdout), [1]);
  assert.equal(p.homeOf(1), undefined);
});

test("triage off: an idea untouched for 14 days is declined by trickster as today, and no pass runs", { timeout: 120000 }, (t) => {
  const p = pile(t, [due(1, 20), fresh(2)], knob("off"));
  assert.equal(expireIdeas(p.store()).error, undefined);
  assert.equal(p.stage(1), "done");
  assert.match(p.facts(), /untouched for 14 days/);
  assert.equal(p.stage(2), "inbox");
  p.tri("pack");
  assert.deepEqual(p.passFiles(), []);
  assert.doesNotMatch(p.cli(["status", "--no-file"]).stdout, /To triage/);
});

test("triage on (the default): the same idea stays in the Inbox", { timeout: 120000 }, (t) => {
  const p = pile(t, [due(1, 20)]);
  assert.equal(expireIdeas(p.store()).error, undefined);
  assert.equal(p.stage(1), "inbox");
  assert.doesNotMatch(p.facts(), /untouched for/);
});
