// What the script may answer by itself and what `story points <id> --apply` takes as proof (#689,
// docs/specs/stories-stay-true-data.md): a mark never drops work nobody read. Journey: points-net.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world } = require("../helpers/facts-kept");
const { ago, step, aged, seed, base, lineOf, refusedSaying, CODE } = require("../helpers/points");
const { needsLines } = require("../../scripts/story/needs-you");

const T = { timeout: 180000 };
const project = (t, items) => seed(world(t), items);
const apply = (p, id, lines, ...more) => p.run("points", String(id), "--apply", p.answers(...lines), ...more);
const applied = (p, id, lines, ...more) => { const done = apply(p, id, lines, ...more); assert.equal(done.status, 0, `apply ${id}: ${done.stdout}${done.stderr}`); return done.stdout; };
/** `files` committed and pushed to the project's base */
function push(p, files) {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(p.main, file)), { recursive: true });
    fs.writeFileSync(path.join(p.main, file), text);
    p.git("add", "-f", file);
  }
  p.git("commit", "-q", "-m", "more é");
  p.git("push", "-q", "origin", "HEAD:dev");
}

test("equal lines of two stories are only a hint: each needs its answer", T, (t) => {
  const p = project(t, [aged(1, ["Name the currency"]), aged(2, ["name the   currency"])]);
  assert.match(lineOf(p.ok("points", "1"), "1.1"), /same words as 2\.1/);
  refusedSaying(apply(p, 1, [], "--yes", "none"), /1\.1/);
  applied(p, 1, ["1.1 open"], "--yes", "none");
  assert.equal(p.stepOf(1, 1).done, false);
});

test("only a bare `Depends on #n` and bare plan lines are marked", T, (t) => {
  const done = { doneAt: ago(1), resolution: { kind: "done", by: "you", at: ago(1) } };
  const p = project(t, [aged(1, ["Depends on #5.", "Depends on #5, then name the currency", "Spec: docs/specs/totals.md still needs the currency", "Spec: docs/specs/totals-é.md",
    "Tests first: abc1234, test/totals.test.js", "Build, review, ship.", "Spec: the totals and the currency too", "Tests first: the totals, then the cart",
    "Build, review, ship and document it"]), aged(5, [], 27, done)]);
  const out = p.ok("points", "1");
  assert.match(lineOf(out, "1.1"), /\[ended\]/, out);
  for (const ref of ["1.4", "1.5", "1.6"]) assert.match(lineOf(out, ref), /\[old plan\]/, out);
  for (const ref of ["1.2", "1.3", "1.7", "1.8", "1.9"]) assert.doesNotMatch(lineOf(out, ref), /\[/, out);
});

test("the preview prints every point's text, for twice the kept one's too", T, (t) => {
  const p = project(t, [aged(1, ["Show the total", "Say the currency"]), aged(2, ["Name the currency"])]);
  const out = applied(p, 1, ["1.1 open", "1.2 twice 2.1"]);
  assert.match(lineOf(out, "1.1"), /Show the total/, out);
  assert.match(out, /1\.2 {2}Say the currency\n.*twice 2\.1: Name the currency/, out);
});

test("an open proposal is not made a second time", T, (t) => {
  const p = project(t, [aged(1, ["Show the total"]), aged(2, [])]);
  p.git("config", "trickster.mode", "away");
  p.git("config", "trickster.awayUntil", new Date(Date.now() + 3600000).toISOString());
  for (let at = 0; at < 2; at += 1) {
    applied(p, 1, ["1.1 old the cart is gone"], "--yes", "none");
    applied(p, 2, ["2.0 old the cart is gone"], "--yes", "none");
  }
  for (const id of [1, 2]) assert.equal((p.item(id).log || []).filter((entry) => entry.type === "proposal").length, 1, `#${id}`);
});

test("built proof is read from the freshly fetched base, of any size; a failed fetch refuses it", T, (t) => {
  const p = project(t, [aged(1, ["Show the total"])]);
  base(p);
  const old = p.git("rev-parse", "HEAD").trim();
  push(p, { "src/big.js": `${"// filler é\n".repeat(120000)}const late = totalOfTheCart();\n` });
  p.git("update-ref", "refs/remotes/origin/dev", old);
  const lines = ['1.1 built src/big.js: "const late = totalOfTheCart();"'];
  applied(p, 1, lines);
  p.git("remote", "set-url", "origin", path.join(p.dir, "gone é.git"));
  refusedSaying(apply(p, 1, lines), /fetch/);
});

test("a spec or a test file is no proof of built", T, (t) => {
  const p = project(t, [aged(1, ["Show the total"])]);
  base(p);
  push(p, { "docs/specs/cart.md": `${CODE}\n`, "test/cart.test.js": `${CODE}\n` });
  for (const file of ["docs/specs/cart.md", "test/cart.test.js", "./test/cart.test.js"]) refusedSaying(apply(p, 1, [`1.1 built ${file}: "${CODE}"`]), /no proof/);
});

test("unclear points stand after the merge and look lines", T, () => {
  const item = (id, more) => ({ id, stage: "todo", steps: [], ...more });
  const list = { items: [item(1, { steps: [step(1, "Total", 27, { unclear: "With tax?" })] }), item(2, { stage: "look" }), item(3, { stage: "merge", link: { pr: 5 } })] };
  assert.deepEqual(needsLines(list, [{ story: "3", kind: "approved" }]).map((one) => one.source), ["merge", "look", "point"]);
});

test("a story's own question goes when the story gets lines", T, (t) => {
  const p = project(t, [aged(1, [])]);
  applied(p, 1, ["1.0 unclear Is it still wanted?"], "--yes", "none");
  assert.equal(p.item(1).unclear, "Is it still wanted?");
  p.ok("step", "add", "1", "task", "Ask the user é", "--serves", "1");
  assert.equal(p.item(1).unclear, undefined);
});

test("--json gives no mark to the copy that stays and to a folded wish: the reader answers them", T, (t) => {
  const source = aged(9, [], 27, { doneAt: ago(1), resolution: { kind: "put into", to: 1, by: "you", at: ago(1) } });
  const p = project(t, [aged(1, [step(1, "Name the currency"), step(2, "Name the currency"), step(3, "Build, review, ship", 27, { from: 9 })]), source]);
  const marks = JSON.parse(p.ok("points", "1", "--json")).map((point) => [point.ref, point.mark]);
  assert.deepEqual(marks, [["1.1", "twice"], ["1.2", null], ["1.3", null]]);
});

const refusal = (p, id) => require("../../scripts/story/points").pointsRefusal(require("../../scripts/story/store").openStore(p.wt), p.item(id));

test("a story with an open pull request is in work, a closed one is not; the refusal names the next step", T, (t) => {
  const p = project(t, [aged(1, ["Show the total"], 27, { link: { pr: 5, branch: "feature/a" } }), aged(2, ["Name the currency"])]);
  assert.equal(refusal(p, 1), null);
  assert.match(refusal(p, 2), /story points 2 \(then apply the answers: skill orchestrate, list: Old points\)/);
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { 5: { state: "CLOSED", branch: "feature/a" } }, branches: {} }));
  assert.match(refusal(p, 1), /story points 1/);
});

test("only marked points: an empty answers file with --yes none drops them", T, (t) => {
  const p = project(t, [aged(1, ["Build, review, ship."])]);
  applied(p, 1, [], "--yes", "none");
  assert.equal(p.stepOf(1, 1).done, true);
  assert.equal(refusal(p, 1), null);
});
