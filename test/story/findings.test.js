// #438 Fix 3 (docs/specs/workflow-simplify.md "Fix 3: findings policy"): every finding that is not must-fix is an Inbox
// idea with `from` and `expiresAt` (now + findings.inboxDays, default 14); the sweep and the orchestrator decline an idea
// past its expiry through the Inbox decline exit (a fact by "trickster", never an agent proposal), at most once an hour;
// accept clears the expiry, snooze stops it; the retro counts expired and promoted; a CHANGES verdict with no must-fix
// finding is refused by the reviewer's stop hook. The day-15 clock is the file itself (`expiresAt` set in the past).
const test = require("node:test");
const assert = require("node:assert/strict");
const { simplify } = require("../helpers/simplify");
const { rounding } = require("../helpers/guardrails");
const { storyProject } = require("../helpers/story-mgmt");

const DAY = 86400000;
const PAST = "2026-01-01T00:00:00.000Z";
const near = (iso, days) => Math.abs(Date.parse(iso) - (Date.now() + days * DAY)) < DAY;
const isIdea = (one) => one.inbox === true || one.stage === "inbox";
const declines = (p) => p.facts().filter((fact) => fact.kind === "triaged" && fact.data?.exit === "decline");

/** story #1 and one idea from it, as the orchestrator makes it at a reviewer's stop; returns the idea's id */
function ideaFrom(p, text = "Rename the badge é") {
  p.ok("idea", text, "--why", "Why and what", "--from", "1");
  return p.id(text);
}

test("`story idea --from <story>` sets `from` and `expiresAt` 14 days out", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  const id = ideaFrom(p);
  const idea = p.item(id);
  assert.equal(String(idea.from).replace(/\D/g, ""), "1");
  assert.ok(near(idea.expiresAt, 14), String(idea.expiresAt));
  assert.equal(isIdea(idea), true);
});

test("findings.inboxDays sets the days, and a value outside 1-90 is refused by the config", { timeout: 120000 }, (t) => {
  const p = simplify(t, { findings: { inboxDays: 30 } });
  assert.ok(near(p.item(ideaFrom(p)).expiresAt, 30));
  for (const days of [0, 91]) {
    const bad = storyProject(t, { findings: { inboxDays: days } }).run("list");
    assert.notEqual(bad.status, 0, `inboxDays ${days}`);
    assert.match(bad.stderr, /findings.inboxDays/);
  }
});

test("the sweep declines an idea past its expiry: decided and gone from the Inbox, no proposal", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  const id = ideaFrom(p);
  p.patch(id, { expiresAt: PAST });
  p.ok("sweep");
  assert.equal(isIdea(p.item(id)), false, "the idea left the Inbox");
  const [fact] = declines(p);
  assert.ok(fact, JSON.stringify(p.facts().map((one) => one.kind)));
  assert.equal(fact.by, "trickster");
  assert.match(fact.data.reason, /expired after 14 days/);
  assert.equal((p.item(id).log || []).some((entry) => entry.type === "proposal"), false, "an agent's decline would be a proposal");
});

test("`story orchestrate` declines an expired idea the same way", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  const id = ideaFrom(p);
  p.patch(id, { expiresAt: PAST });
  p.run("orchestrate");
  assert.equal(declines(p).length, 1);
  assert.equal(isIdea(p.item(id)), false);
});

test("an idea not yet past its expiry stays in the Inbox", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  const id = ideaFrom(p);
  assert.ok(p.item(id).expiresAt, "the idea expires");
  p.ok("sweep");
  assert.equal(isIdea(p.item(id)), true);
  assert.equal(declines(p).length, 0);
});

test("expiry runs at most once an hour: a second sweep right after leaves a newly expired idea", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  const first = ideaFrom(p, "First idea é");
  const second = ideaFrom(p, "Second idea ü");
  p.patch(first, { expiresAt: PAST });
  p.ok("sweep");
  p.patch(second, { expiresAt: PAST });
  p.ok("sweep");
  assert.deepEqual([isIdea(p.item(first)), isIdea(p.item(second))], [false, true]);
});

test("accept clears the expiry, so the promoted idea is never declined", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  p.ok("main", "add", "Big theme é");
  const id = ideaFrom(p);
  assert.ok(p.item(id).expiresAt, "the idea expires until it is promoted");
  p.ok("triage", String(id), "accept", "--main", String(p.id("Big theme é")));
  assert.equal(p.item(id).expiresAt ?? null, null);
});

test("a snoozed idea is kept: its expiry is stopped", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  const id = ideaFrom(p);
  assert.ok(p.item(id).expiresAt, "the idea expires until it is snoozed");
  p.ok("triage", String(id), "snooze", "--until", "2099-01-01");
  p.patch(id, { expiresAt: PAST });
  p.ok("sweep");
  assert.equal(declines(p).length, 0);
  assert.equal(p.item(id).snoozeUntil ? true : false, true, "still snoozed");
});

test("the retro prints the week's expired and promoted ideas", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  p.ok("main", "add", "Big theme é");
  const [gone, kept] = [ideaFrom(p, "Goes away é"), ideaFrom(p, "Is promoted ü")];
  p.ok("triage", String(kept), "accept", "--main", String(p.id("Big theme é")));
  p.patch(gone, { expiresAt: PAST });
  p.ok("sweep");
  const said = p.ok("retro", "gather", "--out", `${p.dir}/gathered.json`);
  assert.match(said, /expired: 1, promoted: 1/);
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
