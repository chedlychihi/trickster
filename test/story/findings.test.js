// #438 Fix 3 (docs/specs/workflow-simplify.md "Fix 3: findings policy"): every finding that is not must-fix is an Inbox
// idea with `from`; since #1191 (story-list-line.md value 5) no idea gets an end date and none is applied; the retro
// counts the promoted; a CHANGES verdict with no must-fix finding is refused by the reviewer's stop hook.
const test = require("node:test");
const assert = require("node:assert/strict");
const { simplify } = require("../helpers/simplify");
const { rounding } = require("../helpers/guardrails");
const { storyProject } = require("../helpers/story-mgmt");

const DAY = 86400000;
const PAST = "2026-01-01T00:00:00.000Z";
const isIdea = (one) => one.inbox === true || one.stage === "inbox";
const declines = (p) => p.facts().filter((fact) => fact.kind === "triaged" && fact.data?.exit === "decline");

/** story #1 and one idea from it, as the orchestrator makes it at a reviewer's stop; returns the idea's id */
function ideaFrom(p, text = "Rename the badge é") {
  p.ok("idea", text, "--why", "Why and what", "--from", "1");
  return p.id(text);
}

test("`story idea --from <story>` sets `from` and no end date", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  const idea = p.item(ideaFrom(p));
  assert.equal(String(idea.from).replace(/\D/g, ""), "1");
  assert.equal(idea.expiresAt ?? null, null);
  assert.equal(isIdea(idea), true);
});

test("findings.inboxDays is still accepted and sets no end date; a value outside 1-90 is refused by the config", { timeout: 120000 }, (t) => {
  const p = simplify(t, { findings: { inboxDays: 30 } });
  assert.equal(p.item(ideaFrom(p)).expiresAt ?? null, null);
  for (const days of [0, 91]) {
    const bad = storyProject(t, { findings: { inboxDays: days } }).run("list");
    assert.notEqual(bad.status, 0, `inboxDays ${days}`);
    assert.match(bad.stderr, /findings.inboxDays/);
  }
});

for (const command of ["sweep", "orchestrate"]) test(`\`story ${command}\` keeps a finding idea whose stored end date has passed`, { timeout: 120000 }, (t) => {
  const p = simplify(t);
  const id = ideaFrom(p);
  p.patch(id, { expiresAt: PAST });
  p.run(command);
  assert.equal(isIdea(p.item(id)), true, "no idea gets an end date applied (#1191)");
  assert.equal(declines(p).length, 0);
});

test("a snoozed idea is kept", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  const id = ideaFrom(p);
  p.ok("triage", String(id), "snooze", "--until", "2099-01-01");
  p.patch(id, { expiresAt: PAST });
  p.ok("sweep");
  assert.equal(declines(p).length, 0);
  assert.equal(p.item(id).snoozeUntil ? true : false, true, "still snoozed");
});

test("the retro prints the week's promoted ideas, and none expired", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  p.ok("main", "add", "Big theme é");
  const [old, kept] = [ideaFrom(p, "Stays é"), ideaFrom(p, "Is promoted ü")];
  p.ok("triage", String(kept), "accept", "--main", String(p.id("Big theme é")));
  p.patch(old, { expiresAt: PAST });
  p.ok("sweep");
  const said = p.ok("retro", "gather", "--out", `${p.dir}/gathered.json`);
  assert.match(said, /expired: 0, promoted: 1/);
});

test("a CHANGES verdict with no must-fix finding is refused by the stop hook: a finding, a fail-closed CHANGES fact, no approval", { timeout: 120000 }, (t) => {
  const p = rounding(t);
  p.verdict("card-reviewer", "CHANGES", { findings: [] });
  assert.deepEqual(p.verdicts().map((one) => one.data.verdict), ["CHANGES"], "the verdict fact is a CHANGES (review round 1: never dropped)");
  assert.equal(p.factsOf("approved").length, 0);
  assert.ok(p.item().log.some((entry) => entry.type === "finding" && /must-fix/i.test(entry.text)), JSON.stringify(p.item().log.map((entry) => [entry.type, entry.text])));
});

test("a CHANGES verdict with a must-fix finding line is recorded as before", { timeout: 120000 }, (t) => {
  const p = rounding(t);
  p.changes(["src/a.js:1 the cart rounds down"]);
  assert.equal(p.verdicts().length, 1);
});

test("an empty CHANGES at the sha of an earlier APPROVED leaves CHANGES standing, not the approval", { timeout: 120000 }, (t) => {
  const p = rounding(t);
  p.verdict("card-reviewer", "APPROVED");
  p.verdict("card-reviewer", "CHANGES", { findings: [] });
  const last = p.verdicts().at(-1);
  assert.equal(last.data.verdict, "CHANGES");
  assert.equal(last.data.sha, p.head());
});

// #449 (docs/specs/one-away-mode.md value 17): any Inbox idea with no edit, log or fact for findings.inboxDays days is
// declined the same way, reason "untouched for <n> days"; the clock is `touchedAt` (time travel: set in the past).
const OLD = { addedAt: PAST, updatedAt: PAST, touchedAt: PAST };

// #713 (docs/specs/triage-pass.md value 3): the silent 14 days are gone: an untouched idea stays open, the triage pass asks about it
test("an idea untouched for inboxDays days is no longer declined by the sweep: it stays in the Inbox", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  p.ok("idea", "Plain idea é", "--why", "Why and what");
  const id = p.id("Plain idea é");
  p.patch(id, { ...OLD, expiresAt: PAST });
  p.ok("sweep");
  assert.equal(isIdea(p.item(id)), true, "the idea stays in the Inbox");
  assert.equal(declines(p).length, 0);
});

test("an Inbox idea with no expiresAt (added with --stage inbox) stays open once untouched, whatever findings.inboxDays says", { timeout: 120000 }, (t) => {
  const p = simplify(t, { findings: { inboxDays: 30 } });
  p.ok("add", "Old inbox idea ü", "--stage", "inbox");
  const id = p.id("Old inbox idea ü");
  p.patch(id, { ...OLD, expiresAt: undefined });
  p.run("orchestrate");
  assert.equal(isIdea(p.item(id)), true);
  assert.equal(declines(p).length, 0);
});

test("a touched idea stays: an edit within inboxDays keeps an old, unexpired-by-touch idea in the Inbox", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  p.ok("idea", "Edited idea é", "--why", "Why and what");
  const id = p.id("Edited idea é");
  p.patch(id, { addedAt: PAST, expiresAt: PAST, updatedAt: PAST, touchedAt: new Date(Date.now() - 2 * DAY).toISOString() });
  p.ok("sweep");
  assert.equal(isIdea(p.item(id)), true, "touched 2 days ago: not untouched for 14");
  assert.equal(declines(p).length, 0);
});

test("a fresh idea and a snoozed untouched idea are not declined", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  p.ok("idea", "Fresh idea é", "--why", "Why and what");
  p.ok("idea", "Snoozed idea ü", "--why", "Why and what");
  const [fresh, snoozed] = [p.id("Fresh idea é"), p.id("Snoozed idea ü")];
  p.ok("triage", String(snoozed), "snooze", "--until", "2099-01-01");
  p.patch(snoozed, OLD);
  p.ok("sweep");
  assert.deepEqual([isIdea(p.item(fresh)), declines(p).length], [true, 0]);
  assert.ok(p.item(snoozed).snoozeUntil, "still snoozed");
});

test("the retro does not count an untouched idea as expired: nothing closed it", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  p.ok("idea", "Forgotten idea é", "--why", "Why and what");
  p.patch(p.id("Forgotten idea é"), { ...OLD, expiresAt: PAST });
  p.ok("sweep");
  assert.match(p.ok("retro", "gather", "--out", `${p.dir}/gathered.json`), /expired: 0, promoted: 0/);
});
