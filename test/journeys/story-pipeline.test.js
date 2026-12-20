// docs/specs/story-pipeline.md part A (#1116): a story with parts is a main story, finished mains close by themselves (R1-R3, R8),
// the plan size is a setting that warns (R4), and the update keeps today's mains and only lists what it would close (R11). Story CLI and watcher; gh is faked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, story, main, AT } = require("../helpers/simplify");
const { projectTemplate } = require("../helpers/project");
const { openStore } = require("../../scripts/story/store");
const watcher = require("../../scripts/story/watcher");
const { MIGRATIONS } = require("../../scripts/lib/migrations");
const { FORMAT, validateConfig, withDefaults } = require("../../scripts/lib/config");

const SLOW = { timeout: 180000 };
const base = projectTemplate();
test.after(() => { try { base.check(); } finally { base.dispose(); } });

function pipeline(t, config) {
  const p = simplify(t, config ? config : { template: base });
  p.add = (title, ...flags) => { p.ok("add", title, "--kind", "docs", ...flags); return p.id(title); };
  p.part = (parent, title) => p.add(title, "--parent", String(parent));
  p.theme = (title, ...flags) => { p.ok("main", "add", title); const id = p.id(title); if (flags.length) p.ok("set", String(id), ...flags); return id; };
  p.watch = () => p.ok("watch", "--once");
  p.stage = (id) => p.item(id).stage;
  /** how much the story's record holds: its log entries and its facts */
  p.recorded = (id) => (p.item(id).log || []).length + p.facts().filter((fact) => fact.story === String(id)).length;
  /** the story passes the card and brief gate: the only thing left to say is that it has no card yet */
  p.takesCard = (id) => assert.match(p.run("card", "brief", String(id)).stderr, /No job card/, `#${id} takes its own card`);
  return p;
}

test("a story is a main story from its first part, added or attached", SLOW, (t) => {
  const p = pipeline(t);
  const added = p.add("Cart é");
  p.part(added, "Totals é");
  assert.equal(p.item(added).level, "main", "story add --parent");
  const attached = p.add("Login é"), child = p.add("Reset é");
  p.ok("set", String(child), "--parent", String(attached));
  assert.equal(p.item(attached).level, "main", "story set --parent");
});

test("no limit refuses a main story, and stories.caps.mains is gone", SLOW, (t) => {
  const p = pipeline(t);
  for (let at = 1; at <= 8; at += 1) p.ok("main", "add", `Theme ${at} é`);
  assert.equal(p.derived().filter((one) => one.level === "main").length, 8);
  assert.equal(withDefaults({}).stories.caps.mains, undefined);
});

test("a wrong attach is undone with --parent none, and the record keeps both", SLOW, (t) => {
  const p = pipeline(t);
  const cart = p.add("Cart é"), idea = p.add("Search é");
  const before = p.recorded(idea);
  p.ok("set", String(idea), "--parent", String(cart));
  const attached = p.recorded(idea);
  p.ok("set", String(idea), "--parent", "none");
  assert.ok(attached > before, "the attach is on the record");
  assert.ok(p.recorded(idea) > attached, "and so is the undo");
  assert.equal(p.item(idea).parent, undefined);
  p.watch();
  assert.notEqual(p.stage(cart), "done", "a story left without parts is not closed");
  p.takesCard(cart);
});

test("a story with its own branch gets a part and still takes its card", SLOW, (t) => {
  const p = pipeline(t);
  const own = p.add("Cart é");
  p.ok("set", String(own), "--branch", "feature/own");
  p.part(own, "Totals é");
  assert.equal(p.item(own).level, "main");
  p.takesCard(own);
});

test("a story with an agreed spec gets a part and still takes its card", SLOW, (t) => {
  const p = pipeline(t);
  const own = p.add("Cart é");
  p.record(own, "spec-agreed", { branch: "feature/own", commit: "abc1234", spec: "docs/specs/cart.md", values: "1234abcd" });
  p.part(own, "Totals é");
  assert.equal(p.item(own).level, "main");
  p.takesCard(own);
});

test("its own merge counts as its first part: it closes only when that and every part is done", SLOW, (t) => {
  const p = pipeline(t);
  const own = p.add("Cart é");
  p.ok("set", String(own), "--branch", "feature/own");
  const part = p.part(own, "Totals é");
  assert.equal(p.item(own).level, "main");
  p.record(own, "merged", { pr: 9, branch: "feature/own" }, "watcher");
  p.watch();
  assert.equal(p.item(own).resolution?.kind, "done", "its own merge is recorded");
  assert.notEqual(p.stage(own), "done", "a part is still open");
  p.ok("done", String(part));
  p.watch();
  assert.equal(p.stage(own), "done");
});

test("parts done do not close a story whose own branch is not merged", SLOW, (t) => {
  const p = pipeline(t);
  const own = p.add("Cart é");
  p.ok("set", String(own), "--branch", "feature/own");
  p.ok("done", String(p.part(own, "Totals é")));
  const plain = p.add("Login é"); // the control: without a branch of its own it does close
  p.ok("done", String(p.part(plain, "Reset é")));
  p.watch();
  assert.equal(p.stage(plain), "done");
  assert.notEqual(p.stage(own), "done");
});

test("a main closes by itself once its parts are all done or dropped, not before", SLOW, (t) => {
  const p = pipeline(t);
  const cart = p.add("Cart é"), first = p.part(cart, "Totals é"), second = p.part(cart, "Coupons é");
  const login = p.add("Login é"), only = p.part(login, "Reset é");
  p.ok("done", String(first));
  p.watch();
  assert.notEqual(p.stage(cart), "done", "a part is still open");
  p.ok("drop", String(second), "--reason", "not needed é");
  p.ok("drop", String(only), "--reason", "not needed é");
  p.watch();
  assert.deepEqual([p.stage(cart), p.stage(login)], ["done", "done"]);
});

test("the merge's story repair closes the main of its last part", SLOW, (t) => {
  const p = pipeline(t);
  const cart = p.add("Cart é"), part = p.part(cart, "Totals é");
  p.ok("set", String(part), "--branch", "feature/totals");
  fs.writeFileSync(p.ghFile, JSON.stringify([{ number: 7, state: "MERGED", title: "Totals é", headRefName: "feature/totals", baseRefName: "main",
    closedAt: AT, mergedAt: AT, mergeCommit: { oid: "a".repeat(40) } }]));
  const done = watcher.tick(openStore(p.main), { pr: 7, env: { ...process.env, ...p.env }, cwd: p.main });
  assert.equal(done.error, undefined);
  assert.equal(p.stage(part), "done");
  assert.equal(p.stage(cart), "done");
});

test("an Inbox part keeps its main open", SLOW, (t) => {
  const p = pipeline(t);
  const cart = p.add("Cart é"), part = p.part(cart, "Totals é");
  p.ok("idea", "Rounding é", "--main", String(cart));
  p.ok("done", String(part));
  p.watch();
  assert.notEqual(p.stage(cart), "done");
});

test("an open Done-when line holds a main until a part meets it", SLOW, (t) => {
  const p = pipeline(t);
  const held = p.theme("Cart é", "--done-when", "totals show é");
  p.ok("done", String(p.part(held, "Totals é")));
  const free = p.theme("Login é");
  p.ok("done", String(p.part(free, "Reset é")));
  p.watch();
  assert.equal(p.stage(free), "done", "no lines: it closes");
  assert.notEqual(p.stage(held), "done", "an open line holds it");
  p.ok("idea", "Show totals é", "--main", String(held));
  const meets = p.id("Show totals é");
  p.ok("triage", String(meets), "accept", "--main", String(held), "--moves", "1");
  p.ok("done", String(meets));
  p.watch();
  assert.equal(p.stage(held), "done", "every line met");
});

test("a picked feature closes the same way, and its open Done-when line holds it too", SLOW, (t) => {
  const p = pipeline(t);
  const free = p.add("Cart é"), held = p.add("Login é", "--done-when", "reset works é");
  const parts = [p.part(free, "Totals é"), p.part(held, "Reset é")];
  p.ok("batch", "set", "Night", String(free), String(held));
  for (const part of parts) p.ok("done", String(part));
  p.watch();
  assert.equal(p.stage(free), "done");
  assert.notEqual(p.stage(held), "done");
});

test("a wrong close is undone with story reopen: upkeep leaves it open and the record keeps both", SLOW, (t) => {
  const p = pipeline(t);
  const cart = p.add("Cart é"), part = p.part(cart, "Totals é");
  p.ok("done", String(part));
  const before = p.recorded(cart);
  p.watch();
  assert.equal(p.stage(cart), "done");
  const closed = p.recorded(cart);
  assert.ok(closed > before, "the close is on the record");
  p.ok("reopen", String(cart), "more to do é");
  p.watch();
  assert.notEqual(p.stage(cart), "done", "not closed again");
  assert.ok(p.recorded(cart) >= closed, "the close stays on the record");
  assert.equal(p.item(cart).reopened, 1);
});

const mentions = (text, pattern) => text.split(/\r?\n/).filter((line) => pattern.test(line));
const SIZE = /planSize|plan size/i;
/** `story batch …` that is taken; true when it warned about the plan's size */
function taken(p, ...args) {
  const done = p.run("batch", ...args);
  assert.equal(done.status, 0, `batch ${args.join(" ")}: ${done.stdout}${done.stderr}`);
  return mentions(`${done.stdout}\n${done.stderr}`, SIZE).length > 0;
}
const stories = (p, count) => Array.from({ length: count }, (_, at) => String(p.add(`Feature ${at + 1} é`)));

test("a plan over the default size of 3 warns and is taken, by set and by add", SLOW, (t) => {
  const p = pipeline(t);
  const ids = stories(p, 5);
  assert.equal(taken(p, "set", "Night", ...ids.slice(0, 4)), true);
  assert.equal(p.list().batch.ids.length, 4);
  assert.equal(taken(p, "add", ids[4], "--why", "owner é"), true);
  assert.equal(p.list().batch.ids.length, 5);
});

test("finished stories and blockers do not count against the plan size", SLOW, (t) => {
  const p = pipeline(t);
  const ids = stories(p, 6);
  assert.equal(taken(p, "set", "Night", ...ids.slice(0, 3)), false);
  p.ok("set", ids[3], "--tag", "ship-blocker");
  assert.equal(taken(p, "add", ids[3], "--why", "main is red é"), false, "a blocker stays beside");
  p.ok("done", ids[0]);
  assert.equal(taken(p, "add", ids[4], "--why", "next é"), false, "a finished story frees its place");
  assert.equal(taken(p, "add", ids[5], "--why", "more é"), true);
});

test("the active profile's planSize sets the size: a plan of 6 over 5 warns and is taken", SLOW, (t) => {
  const p = pipeline(t, { work: { default: "turbo", profiles: { turbo: { planSize: 5 } } } });
  const ids = stories(p, 6);
  assert.equal(taken(p, "set", "Night", ...ids.slice(0, 5)), false);
  assert.equal(taken(p, "add", ids[5], "--why", "owner é"), true);
  assert.equal(p.list().batch.ids.length, 6);
});

test("planSize is 3 to 5 in every work profile, default 3", () => {
  const errors = (planSize) => validateConfig({ version: FORMAT, trickster: "0.1.4", work: { profiles: { light: { planSize } } } });
  for (const good of [3, 4, 5]) assert.deepEqual(errors(good), [], `planSize ${good}`);
  for (const bad of [2, 6, "3"]) assert.ok(errors(bad).length > 0, `planSize ${JSON.stringify(bad)} is refused`);
  assert.deepEqual(Object.values(withDefaults({}).work.profiles).map((one) => one.planSize), [3, 3, 3, 3]);
});

const steps = () => MIGRATIONS.filter((one) => one.to > 19);
test("the update drops stories.caps.mains from the config, once, and keeps the other caps", () => {
  assert.ok(FORMAT >= 20, "a new config format");
  const run = (raw) => steps().filter((one) => one.config).reduce((next, step) => step.config(next), structuredClone(raw));
  const once = run({ version: 19, trickster: "0.1.4", stories: { staleDays: 9, caps: { mains: 3, inFlightPerMain: 1 } } });
  assert.deepEqual(once.stories, { staleDays: 9, caps: { inFlightPerMain: 1 } });
  assert.deepEqual(run(once), once);
});

test("after the update today's mains and the open plan are kept, and the first upkeep only lists what it would close", SLOW, (t) => {
  const p = pipeline(t);
  const finished = { resolution: { kind: "done", by: "you", at: AT }, doneAt: AT };
  const batch = { name: "Old", goal: null, ids: [4], at: AT };
  p.seed([main(2), story(3, { parent: 2, ...finished }), main(4), story(5, { parent: 4 })], { batch });
  const marker = path.join(p.state, "format.json");
  fs.writeFileSync(marker, JSON.stringify({ format: 19 }));
  assert.ok(FORMAT >= 20, "a new state format");
  for (const step of steps().filter((one) => one.state)) step.state(p.state);
  fs.writeFileSync(marker, JSON.stringify({ format: FORMAT }));
  const kept = () => { const list = p.list(); return [list.batch.ids, [2, 4].map((id) => p.item(id).level), p.stage(2) === "done"]; };
  assert.deepEqual(kept(), [[4], ["main", "main"], false], "the update itself closes nothing");
  const said = p.watch();
  assert.ok(mentions(said, /#2\b/).length, `lists #2:\n${said}`);
  assert.equal(mentions(said, /#4\b/).length, 0, "not the one with an open part");
  assert.deepEqual(kept(), [[4], ["main", "main"], false], "the first upkeep closes nothing");
  p.watch();
  assert.deepEqual(kept(), [[4], ["main", "main"], false], "nor a later one before the yes");
});
