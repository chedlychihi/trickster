// docs/specs/gap-place.md (#1190 part G), journey gap-place, Test plan points 1, 3 and 6 and the `--ask` half of 5: the real
// story CLI in throwaway projects. Reports, review, merge and the fix round: gap-place-reports.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { gitIn, templateSet } = require("../helpers/project");
const { smallCard } = require("../helpers/card");
const { specText, readySpec } = require("../helpers/spec-ready");
const { startAgent } = require("../helpers/story-facts-setup");
const { needsLines } = require("../../scripts/story/needs-you");
const { openStore } = require("../../scripts/story/store");

const T = { timeout: 300000 };
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

/** stories `titles` (#1, …); p.card(id, ...files) saves a card naming them; p.gap(text, ...files) files a gap → { out, id } */
function world(t, ...titles) {
  const p = storyProject(t, { template: tpls, branches: { base: "main" } });
  for (const title of titles) p.ok("add", title, "--kind", "chore");
  p.card = (id, ...files) => {
    const file = path.join(p.dir, `card ${id}.md`);
    fs.writeFileSync(file, smallCard({ files }));
    return p.ok("card", "save", String(id), file);
  };
  p.gap = (text, ...files) => {
    const out = p.ok("idea", text, "--gap", ...files.flatMap((one) => ["--file", one]));
    return { out, id: p.id(text) };
  };
  return p;
}
const putCommand = (gap, story) => new RegExp(`trickster story put ${gap} into ${story}(?!\\d)`);

test("gap-place 1: a gap in a planned story's file is filed, named with its story by card save, and after put stands in the builder's brief", T, (t) => {
  const p = world(t, "Cart é");
  p.card(1, "src/cart.js");
  const gap = p.gap("The cart hook misses é", "src/cart.js");
  assert.match(gap.out, /^gap → Cart é, with its build$/m);
  assert.equal(p.item(gap.id).inbox, true, "on the gaps list at once");

  const saved = p.card(1, "src/cart.js");
  assert.ok(saved.includes("The cart hook misses é"), saved);
  assert.match(saved, putCommand(gap.id, 1));

  p.ok("put", String(gap.id), "into", "1");
  const brief = p.ok("card", "brief", "1");
  assert.ok(brief.includes("The cart hook misses é"), brief);
});

test("gap-place 1: a file named only in the spec's Touches names the story", T, (t) => {
  const p = world(t);
  p.ok("add", "Totals é", "--kind", "feature", "--branch", "feature/x");
  const at = p.git("rev-parse", "main").trim().slice(0, 9);
  readySpec(p, 1, { branch: "feature/x", text: specText(1, { at, parts: { Touches: "`src/totals.js`" } }) });
  assert.match(p.gap("Totals round twice é", "src/totals.js").out, /^gap → Totals é, with its build$/m);
});

test("gap-place 1: a gap in a file whose build runs waits for a fix round, else the gaps list", T, (t) => {
  const p = world(t, "Cart é");
  p.card(1, "src/cart.js");
  assert.equal(startAgent(p, "builder").status, 0);
  assert.match(p.gap("Late gap é", "src/cart.js").out, /^gap → Cart é, if it gets a fix round; else the gaps list$/m);
});

test("gap-place 3: no file, a pattern or no story goes to the gaps list; of two stories the higher one is named", T, (t) => {
  const p = world(t, "Lower é", "Higher é", "Pattern é");
  p.card(1, "src/cart.js");
  p.card(2, "src/cart.js");
  p.card(3, "lib/**");
  p.ok("move", "2", "first");
  for (const [text, ...files] of [["No file é"], ["A pattern only é", "lib/a.js"], ["Nobody's file é", "src/none.js"]]) {
    assert.match(p.gap(text, ...files).out, /^gap → gaps list$/m, text);
  }
  assert.match(p.gap("Shared file é", "src/cart.js").out, /^gap → Higher é, with its build$/m);
});

test("gap-place 3: a story below the line takes no gap", T, (t) => {
  const p = world(t, "Above é", "Below é");
  p.card(2, "src/below.js");
  p.ok("line", "after", "1");
  assert.match(p.gap("Below the line é", "src/below.js").out, /^gap → gaps list$/m);
});

test("gap-place 3: card save names at most 3 of 4 gaps", T, (t) => {
  const p = world(t, "Cart é");
  const gaps = [1, 2, 3, 4].map((n) => p.gap(`Gap number ${n} é`, "src/cart.js"));
  const saved = p.card(1, "src/cart.js");
  assert.equal(gaps.filter((gap) => putCommand(gap.id, 1).test(saved)).length, 3, saved);
});

test("gap-place 5: a gap that asks stands in Needs you and on no card", T, (t) => {
  const p = world(t, "Cart é");
  p.ok("idea", "The limit is too low é", "--gap", "--file", "src/cart.js", "--ask", "Raise the limit é?");
  const id = p.id("The limit is too low é");
  const needs = needsLines(openStore(p.main).read());
  assert.ok(needs.some((one) => one.story === id && one.text.includes("Raise the limit é?")), JSON.stringify(needs));
  const saved = p.card(1, "src/cart.js");
  assert.ok(!saved.includes("The limit is too low é"), saved);
});

/** merged as a ship records it */
const merged = (p, id) => assert.equal(openStore(p.main).record({ story: String(id), kind: "merged", by: "ship", via: "tool", data: { pr: id } }).status, 200);

test("gap-place 6: the recap counts found, fixed, taken and listed gaps since the last recap", T, (t) => {
  const p = world(t);
  const branch = gitIn(p.wt, "rev-parse", "--abbrev-ref", "HEAD").trim();
  p.ok("add", "Ticked é", "--kind", "chore", "--branch", branch);
  p.ok("add", "Merged é", "--kind", "chore", "--branch", "feature/m2");
  p.ok("add", "Open é", "--kind", "chore");
  const gaps = [1, 2, 3, 4, 5, 6].map((n) => p.gap(`Gap ${n} é`).id);
  [1, 2, 3].forEach((story) => p.ok("put", String(gaps[story - 1]), "into", String(story)));
  fs.writeFileSync(path.join(p.wt, "fix é.txt"), "fixed");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "fix é");
  p.ok("tick", `1.${p.item(1).steps.find((step) => step.from === gaps[0]).id}`, gitIn(p.wt, "rev-parse", "HEAD").trim());
  merged(p, 2);
  p.ok("recap", "2", "fixed", "A thing é", "It works é.");

  const first = p.ok("recap", "--next");
  assert.match(first, /^Gaps: 6 found, 1 fixed, 1 taken by stories, 4 on the gaps list$/m); // story 2 merged with its line open: the gap is open again
  p.gap("After the recap é");
  assert.match(p.ok("recap", "--next"), /^Gaps: 1 found, 0 fixed, 0 taken by stories, 1 on the gaps list$/m);
});

test("gap-place 6: Line reached carries the same counts", T, (t) => {
  const p = world(t, "Only é", "Next é");
  p.ok("line", "after", "1");
  p.gap("One gap é");
  p.gap("Two gap é");
  merged(p, 1);
  const out = p.ok("line");
  assert.match(out, /Line reached/);
  assert.match(out, /Gaps: 2 found, 0 fixed, 0 taken by stories, 2 on the gaps list/);
});

test("gap-place 4: the same gap is not filed again while its taker is open, or for 30 days after a no", T, (t) => {
  const { file } = require("../../scripts/story/gap-place");
  const p = world(t, "Cart é");
  const taken = p.gap("The cart hook misses é", "src/cart.js"), declined = p.gap("The button is grey é");
  p.ok("put", String(taken.id), "into", "1");
  p.ok("end", String(declined.id), "dropped", "--why", "not wanted é");
  const store = openStore(p.main);
  const count = () => store.read().items.filter((one) => one.gap).length;
  const again = (now) => file(store, [{ text: "The cart hook misses é", files: [] }, { text: "The button is grey é", files: [] }], now);
  again(Date.now());
  assert.equal(count(), 2, "both known");
  again(Date.now() + 31 * 86400000);
  assert.equal(count(), 3, "the declined one comes back after 30 days; the taken one waits for its story");
});

test("gap-place 4: text after the files' bracket is allowed", T, () => {
  const { gapsOf } = require("../../scripts/story/fact-lines");
  const { gaps, bad } = gapsOf(["gap: The hook drops a line é [a.js, b.js].", "gap: The brief has no branch é [c.js] seen twice", "gap: It reads list[0] wrong é", "gap: [d.js]."]);
  assert.deepEqual(gaps.map((one) => [one.text, one.files]), [["The hook drops a line é", ["a.js", "b.js"]], ["The brief has no branch é seen twice", ["c.js"]], ["It reads list[0] wrong é", []]]);
  assert.equal(bad.length, 1, "a bracket alone is no sentence");
});

test("gap-place 2: control and bidi characters of a gap's title reach neither card save nor the brief", T, (t) => {
  const p = world(t, "Cart é");
  p.card(1, "src/cart.js");
  p.ok("idea", "Odd \u001b\u0007\u202e title é", "--gap", "--file", "src/cart.js");
  const id = openStore(p.main).read().items.find((one) => one.gap).id;
  const raw = /[\u001b\u0007\u202e]/;
  const saved = p.card(1, "src/cart.js");
  assert.match(saved, putCommand(id, 1));
  assert.doesNotMatch(saved, raw);
  p.ok("put", String(id), "into", "1");
  const brief = p.ok("card", "brief", "1");
  assert.match(brief, /^Taken gap, line 1\./m);
  assert.doesNotMatch(brief.split("\n").filter((line) => line.startsWith("Taken gap")).join("\n"), raw);
});
