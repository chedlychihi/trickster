// #1181 (docs/features/screen-work.md): format 21 turns uxFindings { big, small } (they counted faults) into
// { proposals, rounds }. Pure functions of MIGRATIONS; no process.
const test = require("node:test");
const assert = require("node:assert/strict");
const { MIGRATIONS } = require("../../scripts/lib/migrations");
const { validateConfig } = require("../../scripts/lib/config");

const step = () => { const found = MIGRATIONS.find((one) => one.to === 21); assert.ok(found, "MIGRATIONS has no step `to: 21`"); return found; };
const noticeOf = (raw) => (typeof step().notice === "function" ? step().notice(raw) : step().notice);
const raw = (uxFindings) => ({ version: 20, trickster: "1.0.0", ...(uxFindings ? { work: { profiles: { normal: { uxFindings, builders: 1 } } } } : {}) });
const migrate = (uxFindings) => step().config(raw(uxFindings)).work.profiles.normal;

test("0 and 0 becomes rounds 0: the round stays off", () => {
  const { uxFindings, builders } = migrate({ big: 0, small: 0 });
  assert.equal(uxFindings.rounds, 0);
  assert.equal(uxFindings.big, undefined);
  assert.equal(uxFindings.small, undefined);
  assert.equal(builders, 1, "the profile's other knobs stay");
});

test("else proposals is the larger number, at most 3, and the result is a valid config", () => {
  for (const [old, proposals] of [[{ big: 10, small: 5 }, 3], [{ big: 2, small: 1 }, 2], [{ big: 0, small: 1 }, 1]]) {
    const next = step().config(raw(old));
    const { uxFindings } = next.work.profiles.normal;
    assert.equal(uxFindings.proposals, proposals, JSON.stringify(old));
    assert.notEqual(uxFindings.rounds, 0);
    assert.equal(uxFindings.big, undefined);
    assert.deepEqual(validateConfig({ ...next, version: 21 }), []);
  }
});

test("the notice names both new numbers; nothing set changes nothing and says nothing; a second run is the same", () => {
  assert.match(noticeOf(raw({ big: 10, small: 5 })), /proposals/);
  assert.match(noticeOf(raw({ big: 10, small: 5 })), /rounds/);
  assert.deepEqual(step().config(raw()), raw());
  assert.equal(noticeOf(raw()), null);
  const once = step().config(raw({ big: 10, small: 5 }));
  assert.deepEqual(step().config(structuredClone(once)), once);
});

// #1228 Part 5: rounds 0 meant "check off" until now
test("an update tells a rounds 0 project that the design check runs again and names the off switch", { timeout: 120000 }, () => {
  const said = (rounds) => MIGRATIONS.filter((one) => one.to > 25).map((one) => {
    const at = { ...raw({ proposals: 3, rounds }), version: 25, ui: { files: ["web/**"] } };
    return typeof one.notice === "function" ? one.notice(at) : one.notice;
  }).filter(Boolean).join("\n");
  assert.match(said(0), /uxReviewer/);
  assert.doesNotMatch(said(1), /uxReviewer/);
});
