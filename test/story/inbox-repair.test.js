// #805: ideas an older version left in the Inbox with their work done (their facts already seen) are repaired by the
// same rule, once, inside the stories lock; a later return to the Inbox sticks.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { inbox, idea, line, CLI, WORKED } = require("../helpers/inbox-work");

const T = { timeout: 180000 };
const MERGED = "2026-10-02T12:00:00.000Z";
const SHA = "a".repeat(40);
const WORK = [line(1, "agent-started", { role: "builder" }), line(1, "built"), line(1, "merged", { pr: 11, at: MERGED }, MERGED), line(2, "built")];
/** #1 merged and #2 built, both stuck; #3 only reviewed */
const stuck = (t, options = {}) => inbox(t, [idea(1), idea(2), idea(3)], { facts: [...WORK, line(3, "agent-started", { role: "card-reviewer" })], ...options });
/** a stored story with the defaults any write adds; an idea has no place in the list (#1191) */
const filled = (item) => { const full = JSON.parse(JSON.stringify(require("../../scripts/story/stories").normalize({ items: [item] }).items[0])); if (full.inbox) delete full.order; return full; };
const inInbox = (p) => p.saved().items.filter((one) => one.inbox).map((one) => one.id);
const moves = (p, id) => (p.item(id).log || []).filter((entry) => entry.type === "stage-move").length;
const repaired = (p) => { assert.deepEqual(inInbox(p), [3]); assert.equal(p.stage(1), "done"); };

test("the first write repairs stuck stories, a merged one Done at the time of its merge", T, (t) => {
  const p = stuck(t);
  const before = p.item(3);
  const facts = p.facts();
  assert.equal(p.store().reconcile().error, undefined);
  repaired(p);
  const merged = p.item(1);
  assert.deepEqual([merged.doneAt, merged.resolution.at, merged.resolution.pr, merged.factsSeen], [MERGED, MERGED, 11, 3]);
  assert.equal(p.item(2).expiresAt, undefined);
  assert.equal(moves(p, 1), 1);
  assert.deepEqual(p.item(3), filled(before), "a story with no work is untouched");
  assert.equal(p.facts(), facts, "the repair writes no fact");
});

test("a second run of the repair changes no byte", T, (t) => {
  const p = stuck(t);
  p.store().reconcile();
  repaired(p);
  const [list, facts] = [p.raw(), p.facts()];
  p.store().reconcile();
  assert.equal(p.tick().status, 200);
  assert.deepEqual([p.raw(), p.facts()], [list, facts]);
});

test("a story the owner returns to the Inbox after the repair stays through later writes", T, (t) => {
  const p = stuck(t);
  p.store().reconcile();
  repaired(p);
  assert.equal(require("../../scripts/story/typed-set").typedSet(p.store(), 2, { stage: "inbox" }, { agent: false }).error, undefined);
  p.store().reconcile();
  assert.equal(p.tick().status, 200);
  const added = p.cli(["idea", "Another idea é", "--why", "Why and what"]);
  assert.equal(added.status, 0, added.stderr);
  p.store().reconcile();
  assert.equal(p.item(2).inbox, true);
});

test("the repair counts only this clone's facts, bare or lettered, and leaves decided and held stories", T, (t) => {
  const declined = idea(4, { inbox: undefined, expiresAt: undefined, doneAt: WORKED, resolution: { kind: "wont-do", reason: "no", by: "you", at: WORKED } });
  const foreign = [{ ref: "b-1", title: "Theirs é", pr: 40, branch: null, mergedAt: MERGED }];
  const p = inbox(t, [idea(1), idea(2), idea(3), declined, idea(5, { hold: { reason: "waiting" } })], {
    facts: [line("b-1", "merged", { pr: 40 }), line("a-2", "built"), line(3, "built"), line(4, "built"), line(4, "merged", { pr: 41 }), line(5, "merged", { pr: 42 })],
    list: { foreign },
  });
  const before = p.item(4);
  p.store().reconcile();
  assert.deepEqual([p.item(1).inbox, p.item(2).inbox, p.item(3).inbox], [true, undefined, undefined]);
  assert.deepEqual(p.item(4), filled(before));
  assert.equal(p.item(5).hold.reason, "waiting");
  assert.equal(p.item(5).resolution, undefined);
  assert.deepEqual(p.saved().foreign, foreign);
});

test("open steps, open sub-tasks, open sub-stories, a broken facts line or a full cap stop no repair", T, (t) => {
  const merges = [1, 2, 3].map((id) => line(id, "merged", { pr: 50 + id }));
  const built = [5, 6, 7, 8, 9, 10].map((id) => line(id, "built"));
  const p = inbox(t, [
    idea(1, { steps: [{ id: 1, type: "task", text: "Still open é", done: false }], nextStep: 2 }),
    idea(2, { tasks: [{ id: 1, text: "Still open ü", done: false }] }),
    idea(3), idea(4, { inbox: undefined, parent: 3 }),
    ...[5, 6, 7, 8, 9, 10].map((id) => idea(id, { link: { pr: null, branch: `chore/${id}` } })),
  ], { facts: [...merges, '{"story":"5","kind":', ...built], view: { branches: Object.fromEntries([5, 6, 7, 8, 9, 10].map((id) => [`chore/${id}`, { head: SHA, ahead: 1 }])) } });
  assert.equal(p.store().reconcile().error, undefined);
  assert.deepEqual(inInbox(p), []);
});

test("reading the list writes nothing; a refused or listless change leaves the repair for the next write", T, (t) => {
  const p = stuck(t);
  const before = p.raw();
  p.store().read();
  assert.equal(p.cli(["list"]).status, 0);
  p.store().change(() => ({ status: 400, error: "refused" }));
  p.store().change(() => ({ status: 200 }));
  assert.equal(p.raw(), before);
  p.store().reconcile();
  repaired(p);
});

test("a newer trickster's list or a held lock gets no write; the next free write repairs", T, (t) => {
  const p = stuck(t, { list: { version: 99 } });
  const newer = p.raw();
  const refused = p.store().reconcile();
  assert.equal(refused.status, 409);
  assert.match(refused.error, /format 99/, "it says which format the file has");
  assert.equal(p.raw(), newer);
  fs.writeFileSync(p.file, newer.replace('"version": 99', '"version": 3'));
  const lock = `${p.file}.lock`;
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  const held = p.raw();
  assert.equal(p.store().change((list) => ({ status: 200, list }), { lockMs: 200 }).status, 423);
  assert.equal(p.raw(), held);
  fs.rmSync(lock);
  p.store().reconcile();
  repaired(p);
});

test("two processes writing a stuck store at once repair each story once and keep both writes", T, async (t) => {
  const p = stuck(t);
  const add = (title) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, "story", "idea", title, "--why", "Why and what"], { cwd: p.wt, windowsHide: true, timeout: 60000, env: p.env, stdio: ["ignore", "ignore", "pipe"] });
    t.after(() => child.kill());
    let err = "";
    child.stderr.on("data", (chunk) => { err += chunk; });
    child.on("close", (code) => resolve({ code, err }));
  });
  for (const done of await Promise.all([add("First write é"), add("Second write ü")])) assert.equal(done.code, 0, done.err);
  assert.deepEqual(p.saved().items.map((one) => one.title).filter((title) => /write/.test(title)).sort(), ["First write é", "Second write ü"]);
  assert.deepEqual(inInbox(p).filter((id) => id <= 3), [3]);
  assert.equal(moves(p, 1), 1);
  assert.equal(fs.existsSync(path.join(p.wt, ".trickster")), false);
});

test("`story restore` of a copy taken before the repair gets repaired again", T, (t) => {
  const p = stuck(t);
  p.store().reconcile();
  repaired(p);
  const Copies = require("../../scripts/story/copies");
  const copy = Copies.listCopies(p.state).find(({ name }) => !name.startsWith("daily/") && JSON.parse(fs.readFileSync(path.join(p.state, "backups", "list", name), "utf8")).items.find((one) => one.id === 1)?.inbox);
  assert.ok(copy, "the write kept a copy of the stuck list");
  const done = p.cli(["restore", copy.name]);
  assert.equal(done.status, 0, done.stderr);
  repaired(p);
});

test("`doctor --restore` rebuilds worked ideas out of the Inbox and leaves a parked-woken one in it", T, (t) => {
  const added = (id, stage) => line(id, "added", { title: `Rebuilt ${id} é`, kind: "chore", stage });
  const p = inbox(t, null, { facts: [added(1, "inbox"), line(1, "built"), added(2, "todo"), line(2, "built"), line(2, "resolved", { kind: "parked", until: "2026-01-01", reason: "later" })] });
  const done = require("../../scripts/story/restore").restore(p.main, { env: p.env });
  assert.equal(done.status, 200, done.error);
  p.store().reconcile();
  assert.equal(p.item(2).inbox, true, "the parked story's old work is not read again");
  assert.equal(p.item(1).inbox, undefined);
});

test("the first repair leaves a story a parked date brought back, and takes out one worked on since", T, (t) => {
  const parked = (id) => line(id, "resolved", { kind: "parked", until: "2026-01-01", reason: "later" });
  const p = inbox(t, [idea(1), idea(2)], { facts: [line(1, "built"), parked(1), line(2, "built"), parked(2), line(2, "built")] });
  p.store().reconcile();
  assert.deepEqual(inInbox(p), [1]);
});

test("a merge recorded late dates the Done at the time it merged", T, (t) => {
  const late = line(1, "merged", { pr: 11, at: MERGED }, "2026-10-09T08:00:00.000Z");
  const p = inbox(t, [idea(1)], { facts: [late] });
  p.store().reconcile();
  assert.deepEqual([p.item(1).doneAt, p.item(1).resolution.at], [MERGED, MERGED]);
});
