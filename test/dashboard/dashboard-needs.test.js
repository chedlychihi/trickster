// Journey dashboard-needs, job A of docs/features/screens.md (#947, Test plan): `status.needsList` of GET /api/state is one list
// of every kind that waits for the owner, one row a story, and `short` is a story field of the story commands.
// THE INTERFACE these tests pin (names the spec leaves open; the builder follows them):
//   status.needsList: [{ kind, id, updatedAt, address?, command?, answers? }] in the order of the spec table; `id` is the story,
//   `run` the run's id on a check row; `address` the path a page posts to (answer, look), `command` the text to copy (merge, codex, check),
//   `answers` the two answers of a round cap (#1493). `status.needs` stays a number.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { fixture, placeAll, serve, ask, json, lib, TOKEN } = require("../helpers/dashboard-live");
const { legacyMove } = require("../helpers/stage-moves");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const { board, openRow } = require("../helpers/new-board-sample");
const { REFUSAL } = require("../helpers/guardrails");
const { seedState, entry, nightEntry, ownerRefusals, shipsGreen } = require("../helpers/switch");
const { gitIn } = require("../helpers/project");
const { trustDir } = require("../../scripts/lib/main-checkout");

const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
const patch = (where, id, fields) => assert.equal(where.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === id ? { ...one, ...fields } : one)) } })).status, 200);
const add = (where, fields, track) => where.store.change((list) => lib("story", "stories.js").addStory(list, { doneWhen: ["x"], details: "Why and what", ...fields }, { by: "you" }), { placement: { agent: false, track } }).item; // an owner filing: no tracks yet, so no General
const record = (where, name, body) => { fs.mkdirSync(path.join(where.dir, "checks"), { recursive: true }); fs.writeFileSync(path.join(where.dir, "checks", `${name}.json`), JSON.stringify(body)); };
const red = (branch, story, minutes) => ({ at: ago(minutes), pid: 1, branch, sha: "e".repeat(40), story, lanes: [{ name: "unit", status: "red", seconds: 3 }] });
const state = async (dashboard) => json(await ask(dashboard, "/api/state"));
const rowsOf = (body, kind) => body.status.needsList.filter((row) => (kind ? row.kind === kind : true));

/** The fixture's stories 1 Cart (Codex job done), 2 question, 3 building with an agent, 4 waiting merge; plus 5 blocker, 6 round cap,
 * 7 look, 8 proposal, 9 question AND look (one row), 10 red branch no agent, 11 red branch with an agent; no record but ours */
function sample(t) {
  const where = fixture(t, { extra: { codex: { enabled: true } } });
  fs.rmSync(path.join(where.dir, "checks"), { recursive: true, force: true });
  fs.writeFileSync(path.join(where.dir, "codex", "1.json"), JSON.stringify({ id: 1, branch: "feature/a-1-cart", worktree: "wt", state: "done" }));
  const blocker = add(where, { title: "Blocked thing", kind: "feature" });
  patch(where, blocker.id, { needs: "Blocker: the API key is missing" });
  const cap = add(where, { title: "Capped thing", kind: "feature" });
  patch(where, cap.id, { needs: "Answer step 1: Round cap: #6 still CHANGES after 2 fix rounds", steps: [{ id: 1, type: "question", text: `Round cap: #${cap.id} still CHANGES after 2 fix rounds. Open findings: a`, done: false, answer: null, by: "hook", at: ago(30) }], nextStep: 2 });
  const look = add(where, { title: "Look thing", kind: "feature" });
  legacyMove(where.store, look.id, "look", { branch: "feature/a-7-look", pr: 13 });
  const prop = add(where, { title: "Proposal thing", kind: "feature" });
  patch(where, prop.id, { log: [{ at: ago(20), by: "claude", type: "proposal", kind: "later", exit: "accept", text: "Split it" }] });
  const both = add(where, { title: "Both thing", kind: "feature" });
  legacyMove(where.store, both.id, "look", { branch: "feature/a-9-both", pr: 14 });
  patch(where, both.id, { needs: "Which colour?" });
  const idle = add(where, { title: "Idle red", kind: "fix" });
  legacyMove(where.store, idle.id, "building", { branch: "fix/a-10-idle" });
  const busy = add(where, { title: "Busy red", kind: "fix" });
  legacyMove(where.store, busy.id, "building", { branch: "fix/a-11-busy" });
  const list = JSON.parse(fs.readFileSync(path.join(where.dir, "agents-active.json"), "utf8"));
  fs.writeFileSync(path.join(where.dir, "agents-active.json"), JSON.stringify([...list, { role: "builder", job: `#${busy.id} Busy red`, agentId: "busy", since: ago(5) }]));
  record(where, "4000-idle", red("fix/a-10-idle", idle.id, 10));
  record(where, "4100-busy", red("fix/a-11-busy", busy.id, 9));
  where.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.details ? one : { ...one, details: "Why and what" })) } } )); // every story is described: no drift row
  placeAll(where);
  return { where, ids: { blocker: blocker.id, cap: cap.id, look: look.id, prop: prop.id, both: both.id, idle: idle.id, busy: busy.id } };
}

test("the needs list holds each kind once, one row a story, longest wait first, and the count is its length", { timeout: 120000 }, async (t) => {
  const { where, ids } = sample(t);
  const body = await state(await serve(t, where.main));
  const list = body.status.needsList;
  assert.ok(Array.isArray(list), "status.needsList is a list");
  assert.equal(typeof body.status.needs, "number", "status.needs stays a number");
  const kinds = list.map((row) => row.kind);
  for (const kind of ["blocker", "round cap", "question", "look", "merge", "codex", "proposal", "check"]) assert.ok(kinds.includes(kind), `a ${kind} row`);
  assert.equal(new Set(list.filter((row) => row.id !== undefined && row.id !== null).map((row) => row.id)).size, list.filter((row) => row.id !== undefined && row.id !== null).length, "one row a story");
  assert.equal(rowsOf(body).filter((row) => row.id === ids.both).length, 1);
  assert.equal(rowsOf(body).find((row) => row.id === ids.both).kind, "question", "its first kind: the question, not the look");
  const waited = list.filter((row) => row.kind !== "drift").map((row) => Date.parse(row.since) || Infinity);
  assert.deepEqual(waited, [...waited].sort((a, b) => a - b), "longest wait first, an unknown time last (#965)");
  for (const row of list.filter((one) => one.id)) assert.equal(row.updatedAt, where.store.read().items.find((one) => one.id === row.id).updatedAt, `row ${row.id} carries the story's updatedAt`);
});

test("each row names its address or its command, and a round cap brings its two answers", { timeout: 120000 }, async (t) => {
  const { where, ids } = sample(t);
  const body = await state(await serve(t, where.main));
  const of = (id) => rowsOf(body).find((row) => row.id === id);
  assert.equal(of(ids.blocker).address, `/api/stories/${ids.blocker}/answer`);
  assert.equal(of(ids.cap).address, `/api/stories/${ids.cap}/answer`);
  assert.deepEqual(of(ids.cap).answers, ["more", "accept"]);
  assert.equal(of(2).address, "/api/stories/2/answer");
  assert.equal(of(ids.look).address, `/api/story/${ids.look}/look`);
  assert.equal(typeof of(4).command, "string", "a merge row gives the command to copy");
  assert.match(of(1).command, /codex/i, "a Codex row gives the command to copy");
  assert.match(String(of(1).address || of(1).changes), /\/codex\/1\/changes/);
  const check = rowsOf(body, "check");
  assert.equal(typeof check[0].command, "string", "a check row gives the command to copy");
});

test("a round-cap row on the Board has two buttons, More rounds and Accept as it is", { timeout: 120000 }, async (t) => {
  const { where, ids } = sample(t);
  const page = await board(t, await serve(t, where.main));
  await page.until(() => page.$(`[data-need="${ids.cap}"]`), 6000, "the round-cap row");
  const buttons = [...openRow(page, ids.cap).querySelectorAll('[data-control="round-cap"]')];
  assert.deepEqual(buttons.map((one) => [one.getAttribute("data-answer"), one.textContent.trim()]), [["more", "More rounds"], ["accept", "Accept as it is"]]);
});

test("a page loaded before the update posts split or drop: the refusal line, the question stays open", { timeout: 120000 }, async (t) => {
  const { where, ids } = sample(t);
  const dashboard = await serve(t, where.main);
  const origin = `http://127.0.0.1:${dashboard.address().port}`;
  const item = () => where.store.read().items.find((one) => one.id === ids.cap);
  const count = where.store.read().items.length;
  for (const text of ["split", "drop: x"]) {
    const done = await ask(dashboard, `/api/stories/${ids.cap}/answer`, { method: "POST", origin, token: TOKEN, headers: { "sec-fetch-site": "same-origin" }, body: { text, expect: item().updatedAt } });
    assert.equal(done.status, 400, `${text}: ${done.body}`);
    assert.match(json(done).error, REFUSAL, text);
    assert.equal(item().steps[0].done, false, text);
  }
  assert.deepEqual([where.store.read().items.length, item().resolution], [count, undefined]);
});

test("a check row: the newest red run of a branch counts unless an agent works on its story; main counts; a green run after clears it", { timeout: 120000 }, async (t) => {
  const { where, ids } = sample(t);
  record(where, "4200-main", { ...red("main", null, 8), story: null });
  const dashboard = await serve(t, where.main);
  let checks = rowsOf(await state(dashboard), "check");
  assert.deepEqual(checks.map((row) => row.run).sort(), ["4000-idle", "4200-main"], "the idle branch and main; the branch with an agent is left out");
  record(where, "4300-idle-green", { ...red("fix/a-10-idle", ids.idle, 1), lanes: [{ name: "unit", status: "green", seconds: 3 }] });
  checks = rowsOf(await state(dashboard), "check");
  assert.deepEqual(checks.map((row) => row.run), ["4200-main"], "a later green run of the branch clears its row");
});

test("answering a question takes its row off the list once: the count goes down by one", { timeout: 120000 }, async (t) => {
  const { where, ids } = sample(t);
  const dashboard = await serve(t, where.main);
  const before = await state(dashboard);
  const row = rowsOf(before).find((one) => one.id === ids.blocker);
  const origin = `http://127.0.0.1:${dashboard.address().port}`;
  const answered = await ask(dashboard, row.address, { method: "POST", origin, token: TOKEN, headers: { "sec-fetch-site": "same-origin" }, body: { text: "key is in the vault", expect: row.updatedAt } });
  assert.equal(answered.status, 200, answered.body);
  const after = await state(dashboard);
  assert.equal(after.status.needsList.length, before.status.needsList.length - 1);
  assert.ok(!rowsOf(after).some((one) => one.id === ids.blocker), "the row is gone");
  assert.equal(rowsOf(after, "question").length, rowsOf(before, "question").length, "the other rows stay");
});

test("with auto merge on a merge row stays only where the merge waits for the owner", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const merging = (title, pr) => {
    const item = add(where, { title, kind: "fix" }), branch = `fix/a-${item.id}-merge`;
    gitIn(where.main, "branch", branch);
    legacyMove(where.store, item.id, "merge", { pr, branch });
    ready(item.id);
    return { id: item.id, pr, head: gitIn(where.main, "rev-parse", branch).trim() };
  };
  const ready = (id) => { // what trickster needs to merge by itself
    assert.equal(where.store.record({ story: String(id), kind: "verdict", by: "ship", via: "tool", data: { role: "reviewer", verdict: "APPROVED", sha: "a".repeat(40) } }).status, 200);
    shipsGreen(where.dir, [id]);
  };
  ready(4);
  const risky = merging("Risky one", 21), owners = merging("Config change", 22), moved = merging("Moved on", 23);
  patch(where, risky.id, { route: { path: "risky", by: "owner" } });
  ownerRefusals(where.dir, [owners, { ...moved, head: "f".repeat(40) }]); // the last refusal is of an older head
  const rows = async (switches) => {
    seedState(trustDir(where.main), switches);
    return rowsOf(await state(await serve(t, where.main)), "merge").map((row) => row.id).sort((a, b) => a - b);
  };
  const on = { autoMerge: entry("on") };
  assert.deepEqual(await rows({}), [4, risky.id, owners.id, moved.id], "auto merge off: every one waits");
  assert.deepEqual(await rows(on), [risky.id, owners.id], "auto merge on: the risky one and the owner's refused one");
  ownerRefusals(where.dir, [{ ...risky, risky: true }, owners, { ...moved, head: "f".repeat(40) }]);
  assert.deepEqual(await rows(on), [risky.id, owners.id], "a risky refusal also carries owner: true");
  assert.deepEqual(await rows({ ...on, riskyMerge: entry("on") }), [owners.id], "risky merge on");
  assert.deepEqual(await rows({ ...on, nightRun: nightEntry() }), [owners.id], "a night run");
});

// short: the story commands and the list
const run = (p, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
const stored = (p, id) => JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).items.find((one) => one.id === id);

test("short is given by add and idea, changed and removed by set, and listed by `story list`", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  const long = "A story with a very long title that nobody can read at a glance in a list of many stories";
  assert.equal(run(p, "add", long, "--short", "Readable é").status, 0);
  assert.equal(stored(p, 1).short, "Readable é");
  assert.match(run(p, "list").stdout, /Readable é/, "the list prints it");
  assert.equal(run(p, "set", "1", "--short", "Another one").status, 0);
  assert.equal(stored(p, 1).short, "Another one");
  assert.equal(run(p, "set", "1", "--short", "").status, 0);
  assert.equal(stored(p, 1).short, undefined, "an empty one removes it");
  const idea = run(p, "idea", "An idea ü", "--why", "Why and what", "--short", "Idea short");
  assert.equal(idea.status, 0, idea.stderr);
  assert.equal(p.derived().find((one) => one.title === "An idea ü").short, "Idea short");
});

test("short is at most 60 characters, one line, plain text; a longer or two-line one is refused and changes nothing", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  assert.equal(run(p, "add", "Cart").status, 0);
  const before = fs.readFileSync(path.join(p.state, "stories.json"), "utf8");
  for (const bad of ["x".repeat(61), "two\nlines"]) {
    const done = run(p, "set", "1", "--short", bad);
    assert.equal(done.status, 1, `refused: ${JSON.stringify(bad).slice(0, 20)}`);
    assert.match(done.stderr, /short/i);
  }
  assert.equal(fs.readFileSync(path.join(p.state, "stories.json"), "utf8"), before);
  assert.equal(run(p, "set", "1", "--short", "x".repeat(60)).status, 0, "60 is allowed");
});

test("without a short the list prints the title cut at a word with an ellipsis at 60 characters", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  const title = "Make the merge train wait for the slowest required check before it lands anything at all";
  assert.equal(run(p, "add", title).status, 0);
  const printed = run(p, "list").stdout;
  assert.ok(!printed.includes(title), "the whole title is not printed");
  const cut = /(Make the merge train[^\n]*?…)/.exec(printed)?.[1];
  assert.ok(cut, `a cut title: ${printed}`);
  assert.ok(cut.length <= 60 && title.startsWith(cut.slice(0, -1).trimEnd()) && title[cut.length - 1] === " ", `cut at a word: ${cut}`);
});

test("an older version reads and writes a list with short and keeps the field; the list's format number is unchanged", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  assert.equal(run(p, "add", "Cart", "--short", "Kept").status, 0);
  const file = path.join(p.state, "stories.json");
  const was = JSON.parse(fs.readFileSync(file, "utf8"));
  const old = lib("story", "stories.js"); // the writer of today ignores the field: it is a plain optional field of the item
  const store = require("../../scripts/story/store").openStore(p.main);
  assert.equal(store.change((list) => old.setStory(list, "1", { details: "more words" }, { by: "you" })).status, 200);
  assert.equal(stored(p, 1).short, "Kept", "an edit that does not name short keeps it");
  const now = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(now.version, was.version, "the format number is the same");
  assert.equal(now.format, was.format);
});

test("a story whose look was asked is a look row, not a question, though the fact also sets its needs (#941)", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const asked = add(where, { title: "Asked look", kind: "feature" }, "shop");
  legacyMove(where.store, asked.id, "look", { branch: "feature/a-12-asked", pr: 15 });
  patch(where, asked.id, { needs: 'your look: PR #15, then a "Look OK" step' }); // what the look-asked fact writes (story/sync.js)
  const row = rowsOf(await state(await serve(t, where.main))).find((one) => one.id === asked.id);
  assert.deepEqual([row.kind, row.address], ["look", `/api/story/${asked.id}/look`], "the look buttons, not Answer");
});
