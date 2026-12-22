// #1151 part B (docs/specs/board-keeps-itself.md values 4 to 11; journeys board-check, -proof, -undo, -modes). A throwaway
// project; no agent runs: the agent's answer is a file the test writes (test/helpers/board-check.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { open, main, ago, listed, ids } = require("../helpers/triage-pass");
const { board, proof, LINE } = require("../helpers/board-check");

const resolved = (pr) => ({ kind: "done", pr, at: ago(3), by: "you", merged: true });
const merged = (pr) => ({ link: { pr, branch: `fix/pr-${pr}` }, resolution: resolved(pr) });
const closed = (p, id) => p.stage(id) === "done";
const run = (p, answers) => {
  for (const verb of ["check", "apply"]) { const one = p[verb](answers); assert.equal(one.status, 0, `${verb}: ${one.stdout}${one.stderr}`); }
};

test("pack --board lists the built part, the twin and the story with evidence first, packs the knob's number and counts the rest", { timeout: 120000 }, (t) => {
  const many = Array.from({ length: 12 }, (_, at) => open(100 + at, { addedAt: ago(60 - at) }));
  const p = board(t, [main(10, merged(5)), open(11, { parent: 10 }), open(20, { title: "Round the cart total", ...merged(7) }),
    open(21, { title: "Round the cart total" }), open(30), ...many], { config: { work: { profiles: { normal: { checkStories: 5 } } } } });
  p.prs([{ number: 5, title: "Main", body: "Builds #11.", files: [{ path: "src/cart.js" }] },
    { number: 7, title: "Round the cart total", body: "", files: [{ path: "src/cart.js" }] },
    { number: 9, title: "Badge, touches #30", body: "", files: [{ path: "src/badge.js" }] }]);
  const packed = p.boardPack();
  assert.deepEqual(packed.ids.slice(0, 2).sort(), [11, 21]);
  assert.deepEqual(packed.ids.slice(2), [30, 100, 101], "evidence, then the oldest");
  assert.match(packed.out, /\b10 more wait/);
});

test("after the yes a closed story carries its proof, a shrunk one its done and left lines, and only changed ones are packed again", { timeout: 120000 }, (t) => {
  const p = board(t, [open(1, { doneWhen: [] }), open(2, { doneWhen: ["the old line"], title: "Cart Ω", details: "my own words" }), open(3), open(4)]);
  p.boardPack();
  const answers = [{ id: 1, exit: "shrink", done: proof(), left: ["badge still stale"] },
    { id: 2, exit: "shrink", done: proof(), left: ["tax missing"] }, { id: 3, exit: "close", done: proof("src/badge.js") }, { id: 4, exit: "keep" }];
  const shown = p.check(answers);
  assert.equal(shown.status, 0, shown.stdout + shown.stderr);
  assert.deepEqual(ids(shown.stdout).sort(), [1, 2, 3]);
  assert.ok(![1, 2, 3].some((id) => closed(p, id)) && !JSON.stringify(p.item(1)).includes("badge still stale"), "nothing before the yes");
  run(p, answers);
  assert.ok(closed(p, 3));
  assert.match(JSON.stringify(p.item(3)), /src\/badge\.js/);
  assert.deepEqual(p.item(1).doneWhen, ["badge still stale"]);
  assert.deepEqual(p.item(2).doneWhen, ["the old line"]);
  assert.deepEqual([p.item(2).title, p.item(2).details], ["Cart Ω", "my own words"]);
  for (const id of [1, 2]) assert.match(JSON.stringify(p.item(id).log), /src\/cart\.js/);
  assert.match(JSON.stringify(p.item(2).log), /tax missing/);
  p.boardPack(); // what apply itself wrote is settled
  assert.equal(p.cli(["set", "4", "--title", "Cart total, again"]).status, 0);
  assert.deepEqual(p.boardPack().ids, [4]);
});

test("a done claim whose line is not on the base, whose file is untracked or outside the repository is a keep", { timeout: 120000 }, (t) => {
  const p = board(t, [open(1), open(2), open(3), open(4)]);
  const write = (file, text) => fs.writeFileSync(path.join(p.wt, file), `${text}\n`);
  write("src/cart.js", `${LINE}\nconst onTheBranchOnly = 1;`);
  gitIn(p.wt, "commit", "-qam", "branch only");
  write("src/new.js", LINE);
  fs.writeFileSync(path.join(p.dir, "outside.js"), `${LINE}\n`);
  p.boardPack();
  const answers = [{ id: 1, exit: "close", done: proof("src/cart.js", "const onTheBranchOnly = 1;") }, { id: 2, exit: "close", done: proof("src/new.js") },
    { id: 3, exit: "close", done: proof("../outside.js") }, { id: 4, exit: "close", done: proof() }];
  const shown = p.check(answers);
  assert.equal(shown.status, 0, shown.stdout + shown.stderr);
  assert.deepEqual(listed(shown.stdout).map((one) => one.id), [4], shown.stdout);
  run(p, answers);
  assert.deepEqual([1, 2, 3, 4].map((id) => closed(p, id)), [false, false, false, true]);
});

test("a wrong close comes back by reopen or by undo", { timeout: 120000 }, (t) => {
  const p = board(t, [open(1), open(2)]);
  p.boardPack();
  run(p, [{ id: 1, exit: "close", done: proof() }, { id: 2, exit: "close", done: proof() }]);
  assert.ok(closed(p, 1) && closed(p, 2));
  assert.equal(p.cli(["reopen", "1", "not built"]).status, 0);
  assert.equal(p.tri("undo").status, 0);
  assert.ok(!closed(p, 1) && !closed(p, 2));
});

test("an agent neither packs the board nor applies it, and a story changed since is dropped and named", { timeout: 120000 }, (t) => {
  const p = board(t, [open(1), open(2)]);
  const refused = p.cli(["triage", "pack", "--board"], { TRICKSTER_AGENT: "tracker" });
  assert.notEqual(refused.status, 0);
  p.boardPack();
  const answers = [{ id: 1, exit: "close", done: proof() }, { id: 2, exit: "close", done: proof() }];
  assert.equal(p.check(answers).status, 0);
  const agent = p.cli(["triage", "apply", p.answer(answers)], { TRICKSTER_AGENT: "tracker" });
  assert.notEqual(agent.status, 0);
  assert.equal(p.cli(["set", "1", "--title", "Cart, changed"]).status, 0);
  const applied = p.apply(answers);
  assert.match(applied.stdout, /Dropped #1\b/);
  assert.ok(!closed(p, 1) && closed(p, 2), applied.stdout);
});

test("triage off packs no board, ask packs as on, and Away writes nothing but counts what waits", { timeout: 120000 }, (t) => {
  const mode = (value) => board(t, [open(1)], { config: { work: { profiles: { normal: { triage: value } } } } });
  const off = mode("off");
  assert.equal(off.tri("pack", "--board").status, 0);
  assert.deepEqual(off.passFiles(), []);
  assert.deepEqual(mode("ask").boardPack().ids, [1]);
  const away = mode("on");
  away.away();
  const before = away.bytes();
  const said = away.tri("pack", "--board");
  assert.equal(said.status, 0, said.stderr);
  assert.match(said.stdout, /board[^\n]*\b1\b|\b1\b[^\n]*board/i);
  assert.deepEqual(away.passFiles(), []);
  assert.deepEqual(away.bytes(), before);
});
