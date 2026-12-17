// The dashboard's link codes (docs/specs/dashboard-key.md, Spec value 2; story #900): a code works once, for 2 minutes, and
// only the last 5 are kept. The clock is passed in; nothing starts a server.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const { createCodes } = require(path.join(ROOT, "scripts", "dashboard", "key.js"));
const MIN = 60 * 1000;
function clock() { const time = { at: Date.parse("2026-12-12T10:00:00Z") }; return { time, now: () => time.at }; }

test("a code is accepted once, then refused", { timeout: 30000 }, () => {
  const codes = createCodes({ now: clock().now }), code = codes.mint();
  assert.match(code, /^[0-9a-f]{32}$/);
  assert.equal(codes.use(code), true);
  assert.equal(codes.use(code), false, "a used code");
});

test("a code is refused after 2 minutes and accepted just before", { timeout: 30000 }, () => {
  const { time, now } = clock(), codes = createCodes({ now });
  const early = codes.mint(), late = codes.mint();
  time.at += 2 * MIN - 1;
  assert.equal(codes.use(early), true, "just inside 2 minutes");
  time.at += 2;
  assert.equal(codes.use(late), false, "past 2 minutes");
});

test("an unknown code or a non-string is refused", { timeout: 30000 }, () => {
  const codes = createCodes({ now: clock().now });
  codes.mint();
  for (const bad of ["0".repeat(32), "", undefined, null, 5, {}]) assert.equal(codes.use(bad), false, String(bad));
});

test("a sixth code drops the oldest; the other five work", { timeout: 30000 }, () => {
  const codes = createCodes({ now: clock().now }), made = Array.from({ length: 6 }, () => codes.mint());
  assert.equal(codes.use(made[0]), false, "the oldest is gone");
  for (const code of made.slice(1)) assert.equal(codes.use(code), true);
});
