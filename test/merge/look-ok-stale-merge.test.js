// One staleness rule for every way to give the Look OK (#962, docs/specs/look-ok-in-chat.md value 6, Test plan
// "look-ok-stale-merge"): at merge a look-ok of any kind (typed, dashboard, forced, chat) is stale when it is older than the
// newest look-asked of the story, or when that ask's head is not the PR head; a standing Look OK and a look-ok made with no
// ask at all stay valid. Facts are recorded straight into the store, so the rule is tested without the new command or hook.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { lookProject } = require("../helpers/look-ok-chat");
const { read } = require("../helpers/ship");

const wait = (ms = 15) => { const end = Date.now() + ms; while (Date.now() < end); }; // fact times differ by a tick
const ask = (p, head = p.head()) => { wait(); p.store.record({ story: "1", kind: "look-asked", by: "claude", data: { pr: 1, shownAt: new Date().toISOString(), pictures: ["after /"], head } }); wait(); };
const KINDS = {
  typed: (data) => ({ by: "you", data }),
  dashboard: (data) => ({ by: "you", data }),
  forced: (data) => ({ by: "you", via: "forced", data }),
  chat: (data) => ({ by: "you", via: "chat", data: { at: new Date().toISOString(), pictures: ["after /"], pr: 1, head: data.head, ...data } }),
};
const ok = (p, how, data = {}) => { p.store.record({ story: "1", kind: "look-ok", ...KINDS[how]({ pr: 1, head: p.head(), ...data }) }); wait(); };
const stale = (p) => { const run = p.run("merge", ["1"]); assert.equal(run.status, 1, run.stdout + run.stderr); assert.match(run.stderr, /look is old/i); assert.match(run.stderr, /shown and answered again/i); assert.notEqual(read(p.file)[0].state, "MERGED"); };
const passes = (p) => { const run = p.run("merge", ["1"]); assert.equal(run.status, 0, run.stdout + run.stderr); assert.equal(read(p.file)[0].state, "MERGED"); };

for (const how of Object.keys(KINDS)) {
  test(`a ${how} look-ok given after the newest ask passes; one older than a newer ask is stale`, { timeout: 120000 }, (t) => {
    const fresh = lookProject(t);
    ask(fresh); ok(fresh, how); passes(fresh);
    const p = lookProject(t);
    ask(p); ok(p, how); ask(p); // a re-ask after the answer
    stale(p);
    ok(p, how); passes(p); // answered again
  });
}

test("a push after the ask makes every look-ok stale, a new ask at the new head makes a new one count", { timeout: 120000 }, (t) => {
  const p = lookProject(t);
  ask(p); p.fix();
  ok(p, "typed", { head: undefined }); // given after the ask, but the ask named the old head
  stale(p);
  assert.match(p.run("merge", ["1"]).stderr, /a screen file changed after the pictures were shown/); // #1328 value 10
  ask(p); ok(p, "typed"); passes(p);
});

// #1328 (docs/specs/auto-look.md value 10, journey look-early)
test("a Look OK given before the PR opens still counts after a push that changes no screen file", { timeout: 120000 }, (t) => {
  const p = lookProject(t);
  const open = fs.readFileSync(p.file, "utf8");
  fs.writeFileSync(p.file, "[]"); // no PR yet
  const shown = p.shown();
  assert.equal(shown.status, 0, shown.stderr);
  p.say("Look OK");
  assert.equal(p.facts("look-ok").length, 1);
  fs.writeFileSync(p.file, open); // the PR opens
  p.fix("notes é.txt");
  passes(p);
});

test("with ui.files unset a moved head makes the Look OK old", { timeout: 120000 }, (t) => {
  const p = lookProject(t, { files: undefined });
  ask(p); ok(p, "typed"); p.fix("notes é.txt");
  stale(p);
  assert.match(p.run("merge", ["1"]).stderr, /a push came after the pictures were shown/);
});

test("a screen file changed after the ask counts whatever its letter case", { timeout: 120000 }, (t) => {
  const p = lookProject(t, { files: ["web/**/*.html"] });
  ask(p); ok(p, "typed"); p.fix("web/Board.HTML");
  stale(p);
});

test("a chat look-ok must carry the head of the ask it answers", { timeout: 120000 }, (t) => {
  const p = lookProject(t);
  ask(p); ok(p, "chat", { head: "b".repeat(40) });
  stale(p);
});

test("a standing Look OK and a look-ok made with no ask at all stay valid", { timeout: 120000 }, (t) => {
  const standing = lookProject(t);
  ok(standing, "typed", { standing: true }); ask(standing, "c".repeat(40)); // older than the ask, and the ask's head is not the PR's
  passes(standing);
  const old = lookProject(t);
  ok(old, "typed"); passes(old);
});
