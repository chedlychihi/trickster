// An owner's idea that joins a story (docs/specs/idea-joins-story.md, story #946, the third trigger of #894), journey idea-joins-story:
// `story log --kind decision --idea` marks it, the command names the next step, and a spec with fewer answers than ideas is stale at
// every door. Real CLI and hook in a temp project (spaces, non-ASCII letters), on #894's fixture. Checks stable words and numbers.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { scene, ready, specFile, hash8, VALUES } = require("../helpers/stale-specs");
const { inbox, story } = require("../helpers/inbox-work");
const { start, critiqueOf } = require("../helpers/spec-ready");
const { cardFile } = require("../helpers/probe-spec");

const SAID = 'the owner, 14-12: "plan it too é"';
const writer = (p) => start(p, "test-writer", 1, "feature/x");
/** `story log 1 … --kind decision --idea <text>` → { status, text }; extra: more arguments, env: extra variables */
const mark = (p, text, { extra = [], env = {}, kind = "decision" } = {}) => {
  const done = p.cli(["log", "1", SAID, "--kind", kind, "--source", SAID, "--idea", text, ...extra], env);
  return { status: done.status, text: `${done.stdout}${done.stderr}` };
};
/** the spec again with these `## Critique` lines (findings), the values and the Owner line as they were */
const answer = (p, ...findings) => p.again({ findings: ["a finding → Spec value 1", ...findings], count: 1 }); // the header counts findings only
const logOf = (p) => p.item(1).log || [];

test("idea-joins-story: no spec: the answer gives the idea's number and says draft; --idea with another kind is refused", { timeout: 120000 }, (t) => {
  const p = inbox(t, [story(1, { kind: "fix", link: { branch: "feature/x" } })]);
  const done = mark(p, "show the cart total");
  assert.equal(done.status, 0, done.text);
  assert.match(done.text, /idea 1 on .*\(#1\)/);
  assert.match(done.text, /draft/i);
  const note = mark(p, "show the cart total", { kind: "note" });
  assert.notEqual(note.status, 0, note.text);
  assert.match(note.text, /--idea/);
  assert.equal(logOf(p).length, 1, "the refused note is not saved");
});

test("idea-joins-story: the short form of the skills, without a text of its own, saves the idea as the decision's text", { timeout: 120000 }, (t) => {
  const p = inbox(t, [story(1, { kind: "fix", link: { branch: "feature/x" } })]);
  const done = p.cli(["log", "1", "--kind", "decision", "--source", SAID, "--idea", "show the cart total"]);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.match(done.stdout, /idea 1 on .*\(#1\)/);
  assert.equal(logOf(p).at(-1).text, "show the cart total");
});

test("idea-joins-story: an agreed spec and an idea: the answer names the line, the card and every door are held, the idea is quoted; its line opens them", { timeout: 120000 }, (t) => {
  const p = scene(t);
  assert.equal(ready(p).status, 0, "the agreed spec is ready first");
  const done = mark(p, "show the cart total");
  assert.equal(done.status, 0, done.text);
  assert.match(done.text, /idea 1 on .*\(#1\)/);
  assert.match(done.text, /Idea 1:/);
  assert.match(done.text, /Spec value/);
  assert.match(done.text, /declined/);
  const held = ready(p);
  assert.equal(held.status, 1, held.text);
  assert.match(held.text, /[^\n]*\(#1\): the spec is stale: idea 1 of the owner has no answer \("show the cart total"\)/);
  assert.match(held.text, /Idea 1: declined/);
  const door = writer(p);
  assert.equal(door.blocked, true, "a test-writer is held");
  assert.match(door.text, /idea 1/);
  const saved = p.cli(["card", "save", "1", cardFile(p)]);
  assert.notEqual(saved.status, 0, "the job card is held");
  assert.match(saved.stderr, /idea 1/);
  answer(p, "Idea 1: show the cart total → Spec value 1");
  assert.equal(ready(p).status, 0, ready(p).text);
  assert.equal(p.cli(["card", "save", "1", cardFile(p)]).status, 0, "the card is saved"); // before the test-writer starts: its start makes the chain full, and a full chain needs tests-written
  assert.equal(writer(p).blocked, false);
});

test("idea-joins-story: a declined idea is saved and asks no new yes; a changed value still does", { timeout: 120000 }, (t) => {
  const p = scene(t);
  assert.equal(mark(p, "make it purple").status, 0);
  assert.equal(ready(p).status, 1);
  const before = specFile(p).match(/^Owner: .*$/m)[0];
  answer(p, "Idea 1: declined: not this story's job");
  const done = ready(p);
  assert.equal(done.status, 0, done.text);
  assert.equal(specFile(p).match(/^Owner: .*$/m)[0], before, "the Owner line is as it was");
  p.again({ findings: ["a finding → Spec value 1", "Idea 1: make it purple → Spec value 2"], count: 1, values: `${VALUES}\n3. Purple.`, hash: hash8(VALUES) });
  assert.match(ready(p).text, /Spec values/, "an idea that changes a value needs the owner's new yes");
});

test("idea-joins-story: a decision without the mark holds nothing; two ideas, one answered: the other is named by its number", { timeout: 120000 }, (t) => {
  const p = scene(t);
  const plain = p.cli(["log", "1", "yes, build it", "--kind", "decision", "--source", SAID]);
  assert.equal(plain.status, 0, plain.stderr);
  assert.doesNotMatch(plain.stdout, /idea \d/i);
  assert.equal(ready(p).status, 0, "no idea, nothing held");
  assert.match(mark(p, "first idea").text, /idea 1 on .*\(#1\)/);
  assert.match(mark(p, "second idea").text, /idea 2 on .*\(#1\)/);
  answer(p, "Idea 1: first idea → Spec value 1");
  const held = ready(p);
  assert.equal(held.status, 1, held.text);
  assert.match(held.text, /idea 2 of the owner has no answer \("second idea"\)/);
  assert.doesNotMatch(held.text, /idea 1 of/);
  assert.match(held.text, /Idea 2: declined/);
});

test("idea-joins-story: the critic's findings still need their own lines; an Idea line is no answer to one", { timeout: 120000 }, (t) => {
  const p = scene(t);
  assert.equal(mark(p, "an idea").status, 0);
  p.again({ findings: ["Idea 1: an idea → Spec value 1"], count: 2 });
  const held = ready(p);
  assert.equal(held.status, 1, held.text);
  assert.match(held.text, /2 of 2 findings have no line/, "the Idea line is not counted as a finding's answer");
});

test("idea-joins-story: the header counts findings only: 2 findings, one finding line and an Idea line: refused for the missing finding", { timeout: 120000 }, (t) => {
  const p = scene(t);
  assert.equal(mark(p, "an idea").status, 0);
  p.again({ findings: ["a finding → Spec value 1", "Idea 1: an idea → Spec value 1"], count: 2 });
  const held = ready(p);
  assert.equal(held.status, 1, held.text);
  assert.match(held.text, /1 of 2 findings have no line/);
});

test("idea-joins-story: a log without the idea (another computer) holds nothing", { timeout: 120000 }, (t) => {
  const q = scene(t);
  assert.equal(mark(q, "an idea").status, 0);
  assert.equal(ready(q).status, 1);
  const log = q.saved();
  log.items.find((one) => one.id === 1).log = logOf(q).filter((one) => one.type !== "decision");
  fs.writeFileSync(q.file, JSON.stringify(log));
  assert.equal(ready(q).status, 0, "another computer's list has no idea: nothing is held");
});

test("idea-joins-story: staleSpecs warn warns and the card saves; tests written: not held", { timeout: 120000 }, (t) => {
  const p = scene(t, { config: { work: { profiles: { normal: { staleSpecs: "warn" } } } } });
  assert.equal(mark(p, "an idea").status, 0);
  const saved = p.cli(["card", "save", "1", cardFile(p)]);
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stderr, /warning: [^\n]*\(#1\): the spec is stale: idea 1/);
  const w = scene(t);
  assert.equal(mark(w, "an idea").status, 0);
  w.record(1, "tests-written", { branch: "feature/x", commit: "abc1234", failing: 2 });
  assert.doesNotMatch(ready(w).text, /idea 1/, "a story with tests is not held");
  assert.equal(writer(w).blocked, false, "its builder starts");
});

test("idea-joins-story: a long idea is cut at 100 characters and its control signs are gone; a subagent cannot mark an idea", { timeout: 120000 }, (t) => {
  const p = scene(t);
  const done = mark(p, `\u001b[31mred\u0007 ${"é".repeat(300)}`);
  assert.equal(done.status, 0, done.text);
  const held = ready(p);
  const quote = /\("([^"]*)"\)/.exec(held.text);
  assert.ok(quote, held.text);
  assert.ok([...quote[1]].length <= 100, `${[...quote[1]].length} characters`);
  assert.doesNotMatch(held.text, /[\u0000-\u0008\u000b-\u001f\u007f]/, "no control signs");
  const before = logOf(p).length;
  const agent = mark(p, "from an agent", { env: { TRICKSTER_AGENT: "1" } });
  assert.notEqual(agent.status, 0, agent.text);
  assert.equal(logOf(p).length, before, "nothing saved");
  assert.doesNotMatch(ready(p).text, /idea 2/);
});
