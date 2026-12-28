// #1208 part B (docs/features/reviews-and-building.md values 2 and 8, Test plan "Journey small-gates"): a doc over its size limit is
// refused at the commit, by the check's measure and setting against the fetched base's tip; a new spec without the Design
// probe's `Loop:` row is stopped by the ready check.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, gitIn, templateSet, minimalConfig } = require("../helpers/project");
const { scene, refused } = require("../helpers/ready-check");
const { sectionOf } = require("../helpers/probe-spec");
const { stagedLint } = require(path.join(ROOT, "scripts", "checks", "staged-lint.js"));

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const lines = (kb) => `${"x".repeat(99)}\n`.repeat(Math.round((kb * 1024) / 100));
const SPEC = "docs/specs/big é.md";

/** A repo whose fetched base holds `onBase`; p.lint() → { line: the refusal or null, told: the lines printed } */
function repo(t, { growth, onBase } = {}) {
  const branches = { base: "main" }; // the ref below is origin/main; the default base is dev
  const config = minimalConfig(growth ? { branches, work: { profiles: { normal: { docs: { growth } } } } } : { branches });
  const p = tpls.copy(t, { config });
  p.stage = (text, file = SPEC) => {
    const target = path.join(p.main, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
    gitIn(p.main, "add", "-A");
  };
  if (onBase) { p.stage(onBase); gitIn(p.main, "commit", "-qm", "an old long spec"); }
  gitIn(p.main, "update-ref", "refs/remotes/origin/main", "HEAD");
  p.lint = () => { const told = []; return { line: stagedLint(p.main, { err: (line) => told.push(line) }), told: told.join("\n") }; };
  return p;
}

test("a staged spec over its limit is refused at the commit with its size and the limit; its Critique does not count", { timeout: 120000 }, (t) => {
  const p = repo(t);
  p.stage(lines(15.6));
  const over = p.lint();
  assert.match(String(over.line), /big é\.md: 15\.\d KB, limit 15 KB/);
  p.stage(`${lines(14)}## Critique\n\n${lines(3)}`);
  assert.equal(p.lint().line, null);
});

test("a spec already over its limit on the base may grow by less than 400 bytes, not more", { timeout: 120000 }, (t) => {
  const old = lines(20);
  const p = repo(t, { onBase: old });
  p.stage(`${old}${lines(0.3)}`);
  assert.equal(p.lint().line, null, "within the room");
  p.stage(`${old}${lines(0.6)}`);
  assert.match(String(p.lint().line), /big é\.md: 20\.6 KB/);
});

test("docs.growth warn prints the line and lets the commit through; off says nothing", { timeout: 120000 }, (t) => {
  const warn = repo(t, { growth: "warn" });
  warn.stage(lines(16));
  const said = warn.lint();
  assert.equal(said.line, null);
  assert.match(said.told, /big é\.md: 1\d\.\d KB, limit 15 KB/);
  const off = repo(t, { growth: "off" });
  off.stage(lines(16));
  assert.deepEqual(off.lint(), { line: null, told: "" });
});

const PROBE = sectionOf().split("\n").slice(1).join("\n"); // the five rows, no Loop

test("ready check: a new spec without the Loop row is stopped; with it, or with none and a reason, it is agreed; an agreed one goes on", { timeout: 300000 }, (t) => {
  const p = scene(t);
  p.spec({ owner: "agreed", parts: { "Design probe": PROBE } });
  const old = p.ready();
  assert.equal(old.status, 0, old.text);
  p.spec({ parts: { "Design probe": PROBE } });
  refused(p, /\bLoop\b/);
  for (const loop of ["Loop: the list opens it, the search closes it, a red check shows a miss", "Loop: none: nothing here stays open"]) {
    p.spec({ parts: { "Design probe": `${PROBE}\n${loop}` } });
    const listed = p.ready("--agreed");
    assert.equal(listed.status, 0, `${loop}: ${listed.text}`);
  }
});

test("a timeout in the size reads keeps the refusals already found and says the size was not judged", { timeout: 120000 }, (t) => {
  const p = repo(t, { onBase: lines(1) });
  p.stage(lines(20), "docs/specs/a é.md"); // judged first
  p.stage(lines(20));
  let calls = 0;
  stagedLint(p.main, { now: () => { calls += 1; return 0; }, err: () => {} });
  const total = calls, told = [];
  calls = 0; // the clock runs out at the last read of the size part: the base's copy of the spec
  const line = stagedLint(p.main, { now: () => (++calls >= total - 1 ? 1e9 : 0), err: (one) => told.push(one) });
  assert.match(String(line), /a é\.md: 20\.0 KB/);
  assert.match(told.join("\n"), /size not judged/);
});
