// Story #63 (docs/specs/test-quality.md): the lane lock's page and config rules, split from test/lane-lock.test.js
// (#280, files under 260 lines). No process, no temp folder: pure functions only.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT, PIN } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only

test("7. the checks page shows the waiting line (escaped) and an old two-attempt record, with no retry insight", () => {
  const { checksPage, runPage } = lib("dashboard", "checks.js");
  const waited = "waiting for unit (held by <b>wt one</b>, pid 12, since 2026-11-25T10:00:00.000Z)";
  const state = { now: Date.parse("2026-11-25T11:00:00.000Z"), config: { state: { retentionDays: 30 } },
    checks: [{ id: "1000-a", at: "2026-11-25T10:30:00.000Z", seconds: 5, red: false, lanes: [{ name: "unit", status: "green", seconds: 5, waited, attempts: [{}, {}] }] }] };
  const page = checksPage(state) + runPage(state, "1000-a");
  assert.match(page, /waiting for unit \(held by &lt;b&gt;wt one&lt;\/b&gt;, pid 12, since /);
  assert.doesNotMatch(page, /<b>wt one/);
  assert.match(page, /2 attempts/);
  assert.doesNotMatch(page, /data-insight="retried"/);
});

// ---------- rules (unit)

const errorsOf = (lanes) => lib("lib", "config.js").validateConfig({ version: 1, trickster: PIN, lanes }).map(String);
const LANE = { name: "unit", command: "npm test", files: ["src/**"] };

test("config: lock is a boolean, lockWaitSeconds a positive number, retry is refused", () => {
  assert.deepEqual(errorsOf([{ ...LANE, lock: false, lockWaitSeconds: 60 }]), []);
  assert.match(errorsOf([{ ...LANE, lock: "no" }]).join("\n"), /lanes\[0\]\.lock/);
  for (const bad of [0, -5, "x"]) assert.match(errorsOf([{ ...LANE, lockWaitSeconds: bad }]).join("\n"), /lanes\[0\]\.lockWaitSeconds/, String(bad));
  assert.match(errorsOf([{ ...LANE, retry: 1 }]).join("\n"), /lanes\[0\]\.retry/);
  assert.match(errorsOf([{ ...LANE, retry: 0 }]).join("\n"), /lanes\[0\]\.retry/);
});

test("REPAIRS: lanes[].retry is dropped from every lane, noticed once, a second run changes nothing", () => {
  const { REPAIRS } = lib("lib", "migrations.js");
  const raw = { version: 1, trickster: PIN, lanes: [{ ...LANE, retry: 1 }, { ...LANE, name: "docs", retry: 0 }, { ...LANE, name: "lint" }] };
  const notices = REPAIRS.map((step) => step.notice?.(structuredClone(raw))).filter(Boolean).join("\n");
  assert.match(notices, /removed lanes\[\]\.retry from unit: a flaky test is fixed, never re-run/);
  assert.match(notices, /removed lanes\[\]\.retry from docs/);
  assert.doesNotMatch(notices, /from lint/);
  const fixed = REPAIRS.reduce((next, step) => (step.config ? step.config(next) : next), structuredClone(raw));
  assert.ok(fixed.lanes.every((lane) => !("retry" in lane)));
  assert.deepEqual(errorsOf(fixed.lanes), []);
  assert.deepEqual(REPAIRS.reduce((next, step) => (step.config ? step.config(next) : next), structuredClone(fixed)), fixed);
  assert.doesNotMatch(REPAIRS.map((step) => step.notice?.(fixed)).filter(Boolean).join("\n"), /retry/, "noticed once");
});
