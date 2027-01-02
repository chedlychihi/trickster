// #1534 (docs/specs/fix-round-1534.md): at card save and ship, a file this branch already shipped green warns instead of
// refusing, and a story on the same branch is never a clash. Beside ship-undeclared-touches.test.js, which is near its
// size limit.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel, put } = require("../helpers/parallel-builds");
const { gitIn } = require("../helpers/project");

const T = { timeout: 180000 };
const BRANCH = "feature/x", OTHER = "feature/a-2-other", FILE = "A/input.txt";
const WARNING = /Warning: [^\n]*#2\)? declares A\/input\.txt; this branch shipped it before, so it is no clash/;

/** story #1 is this worktree's branch, declares B/only.txt and changed A/input.txt */
function world(t) {
  const p = parallel(t);
  p.story({ files: ["B/only.txt"], branch: BRANCH, tree: false });
  p.commit(FILE, "changed by story 1\n");
  p.ship = () => p.run("ship", [...p.args, "--story", "1"]);
  /** story #2 declares the file on its own branch, after what story #1 did before */
  p.other = (more = {}) => p.story({ files: [FILE], branch: OTHER, tree: false, ...more });
  return p;
}
/** story #2 declaring the file on story #1's own branch: linked in the list itself, `story set` refuses a taken branch */
function sharing(p) {
  const id = p.story({ files: [FILE] });
  p.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === id ? { ...one, link: { pr: null, branch: BRANCH } } : one)) } }));
  assert.equal(p.store.read().items.find((one) => one.id === id).link?.branch, BRANCH);
}
const green = (p, run) => assert.equal(run.status, 0, p.say(run));
function stillRefused(p) {
  const saved = p.save(1, FILE);
  assert.equal(saved.status, 1, p.say(saved));
  assert.match(saved.stderr, /refused: [^\n]*declares A\/input\.txt/);
  p.commit("B/more.txt", "more\n");
  const shipped = p.ship();
  assert.equal(shipped.status, 2, p.say(shipped));
  assert.match(shipped.stderr, /Undeclared change: A\/input\.txt is declared by/);
  assert.doesNotMatch(p.say(shipped), /so it is no clash/);
}

test("#1534 shipped file: card save and ship warn past a file an earlier green ship of this branch held", T, (t) => {
  const p = world(t);
  green(p, p.ship());
  p.other();
  const saved = p.save(1, FILE);
  green(p, saved);
  assert.match(p.say(saved), WARNING);
  p.commit(FILE, "changed again by story 1\n");
  const shipped = p.ship();
  green(p, shipped);
  assert.match(p.say(shipped), WARNING);
});

test("#1534 shipped file (guard, passes today): the other branch also changed the file: refused", T, (t) => {
  const p = world(t);
  green(p, p.ship());
  p.other({ tree: true, changed: { [FILE]: "changed by story 2\n" } });
  stillRefused(p);
});

test("#1534 shipped file (guard, passes today): a file pushed by hand, never shipped green: refused", T, (t) => {
  const p = world(t);
  gitIn(p.wt, "push", "-q", "origin", BRANCH);
  p.other();
  stillRefused(p);
});

for (const [name, change] of [
  ["a red ship row", (row) => ({ ...row, status: "red" })],
  ["a ship row git cannot read", (row) => ({ ...row, sha: "0".repeat(40) })],
]) test(`#1534 shipped file (guard, passes today): ${name} leaves the refusal`, T, (t) => {
  const p = world(t);
  green(p, p.ship());
  const log = path.join(p.main, ".trickster", "runs.jsonl");
  const rows = fs.readFileSync(log, "utf8").split("\n").filter(Boolean).map(JSON.parse);
  assert.ok(rows.some((row) => row.kind === "ship" && row.status === "green" && row.sha), "the first ship left its row");
  put(log, rows.map((row) => `${JSON.stringify(row.kind === "ship" ? change(row) : row)}\n`).join(""));
  p.other();
  stillRefused(p);
});

test("#1534 same branch: a story on the same branch declaring the file is no clash for card save or ship, and no line says so", T, (t) => {
  const p = world(t);
  sharing(p);
  const saved = p.save(1, FILE);
  green(p, saved);
  assert.doesNotMatch(p.say(saved), /declares|declared by/);
  const shipped = p.ship();
  green(p, shipped);
  assert.doesNotMatch(p.say(shipped), /declares|declared by/);
});

test("#1534 same branch: ship passes a file the card does not name and a story on the same branch declares", T, (t) => {
  const p = world(t);
  sharing(p);
  const shipped = p.ship();
  green(p, shipped);
  assert.doesNotMatch(p.say(shipped), /declares|declared by/);
});
