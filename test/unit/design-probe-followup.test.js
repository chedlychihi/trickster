// #675 design probe (docs/specs/design-probe.md), Test plan 6 and 8: a follow-up idea (`story idea ... --from <n> --probe`)
// stores `from` and `probe`, is hidden in a batch, needs `--from`, never expires (the sweep, Batch done) while a plain
// `from` idea keeps its 14 days; `story retro log --signal probe-missing` is the main conversation's and the retro
// gather lists it with its count. No test claims an agent is stopped from filing an idea (value 10). Story CLI in a temp
// project (spaces, non-ASCII letters).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify } = require("../helpers/simplify");

const T = { timeout: 120000 };
const DAY = 86400000;
const PAST = "2026-01-01T00:00:00.000Z";
const isIdea = (one) => one.inbox === true || one.stage === "inbox";
const TEXT = "follow-up of #2: rename the badge é";

/** story #1 (the seed) and #2; with `batch`, #2 is in the batch "night" */
function setup(t, { batch = false } = {}) {
  const p = simplify(t);
  Object.assign(p.env, { HOME: p.dir, GIT_CONFIG_GLOBAL: path.join(p.dir, "global gitconfig") });
  fs.writeFileSync(p.env.GIT_CONFIG_GLOBAL, "");
  p.ok("add", "Batch story é", "--done-when", "it works");
  if (batch) p.ok("batch", "set", "night", "2");
  p.track = batch ? ["--track", "general"] : []; // the batch makes the General track an owner must name
  p.probe = (text = TEXT) => { p.ok("idea", text, "--why", "Why and what", "--from", "2", "--probe", ...p.track); return p.id(text); };
  return p;
}

test("idea --probe: stores from and probe, sets no expiry", T, (t) => {
  const p = setup(t);
  const idea = p.item(p.probe());
  assert.equal(Number(String(idea.from).replace(/\D/g, "")), 2);
  assert.equal(idea.probe, true);
  assert.equal(isIdea(idea), true);
  assert.equal(idea.expiresAt ?? null, null, "a probe follow-up never expires");
});

test("idea --probe: a plain from idea still gets its 14 days and no probe flag", T, (t) => {
  const p = setup(t);
  p.ok("idea", "A plain finding ü", "--why", "Why and what", "--from", "2", ...p.track);
  const idea = p.byTitle("A plain finding ü");
  assert.ok(Math.abs(Date.parse(idea.expiresAt) - (Date.now() + 14 * DAY)) < DAY, String(idea.expiresAt));
  assert.notEqual(idea.probe, true);
});

test("idea --probe: refused without --from, nothing written", T, (t) => {
  const p = setup(t);
  p.refuses(["idea", TEXT, "--why", "Why and what", "--probe"], /--probe needs --from/);
});

test("idea --probe: in a batch the idea is a plain Inbox idea (#732: no hidden flag), with no expiry", T, (t) => {
  const p = setup(t, { batch: true });
  const idea = p.item(p.probe());
  assert.equal(idea.stage, "inbox");
  assert.notEqual(idea.hidden, true);
  assert.deepEqual([idea.probe, idea.expiresAt ?? null], [true, null]);
});

test("idea --probe: Batch done shows it and keeps probe with no expiry, a plain from idea gets its 14 days then", T, (t) => {
  const p = setup(t, { batch: true });
  const probe = p.probe();
  p.ok("idea", "A plain finding ü", "--why", "Why and what", "--from", "2", ...p.track);
  p.ok("done", "2");
  p.ok("batch", "done");
  const kept = p.item(probe);
  assert.deepEqual([kept.probe, kept.expiresAt ?? null, isIdea(kept)], [true, null, true]);
  assert.ok(p.byTitle("A plain finding ü").expiresAt, "the plain idea's 14 days start at Batch done");
});

test("idea --probe: snooze and a decline keep the probe flag", T, (t) => {
  const p = setup(t);
  const snoozed = p.probe();
  p.ok("triage", String(snoozed), "snooze", "--until", "2099-01-01");
  assert.equal(p.item(snoozed).probe, true);
  const declined = p.probe("follow-up of #2: another one ü");
  p.ok("triage", String(declined), "decline", "--reason", "not now");
  assert.equal(p.item(declined).probe, true);
});

test("sweep: a 30-day-old probe idea stays in the Inbox, a plain from idea past its 14 days is declined", T, (t) => {
  const p = setup(t);
  const probe = p.probe();
  p.ok("idea", "A plain finding ü", "--why", "Why and what", "--from", "2", ...p.track);
  const plain = p.id("A plain finding ü");
  const old = new Date(Date.now() - 30 * DAY).toISOString();
  p.patch(probe, { addedAt: old, touchedAt: old, updatedAt: old });
  p.patch(plain, { expiresAt: PAST });
  p.ok("sweep");
  assert.equal(isIdea(p.item(probe)), true, "a probe follow-up never expires");
  assert.equal(isIdea(p.item(plain)), false, "a plain from idea does");
});

test("retro log: probe-missing is accepted for the main conversation, twice counts 2, and the gather lists signal and count", T, (t) => {
  const p = setup(t);
  const log = () => p.run("retro", "log", "1", "--signal", "probe-missing", "--subject", "card-reviewer", "--evidence", "no probe line in card-reviewer report");
  for (const turn of [1, 2]) { const done = log(); assert.equal(done.status, 0, done.stderr); assert.match(done.stdout, /probe-missing card-reviewer/, String(turn)); }
  const file = path.join(p.dir, "gathered.json");
  p.ok("retro", "gather", "--out", file);
  const found = JSON.parse(fs.readFileSync(file, "utf8")).problems.filter((one) => one.signal === "probe-missing");
  assert.deepEqual(found.map((one) => [one.subject, one.count]), [["card-reviewer", 2]]);
});

test("retro log: a subagent may not log probe-missing", T, (t) => {
  const p = setup(t);
  const done = p.as("card-reviewer", "retro", "log", "1", "--signal", "probe-missing", "--subject", "card-reviewer", "--evidence", "no probe line in card-reviewer report");
  assert.equal(done.status, 1);
  assert.match(done.stderr, /subagent writes only correction entries/);
});
