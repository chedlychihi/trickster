// docs/specs/test-audit.md, Spec value 4 (#1300): the offer of a test audit beside "Line reached". The story CLI in throwaway
// projects, with a history and run records written by hand. The baseline's own format is not pinned: the first call stores it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world } = require("../helpers/facts-kept");
const { ROOT } = require("../helpers/project");

const T = { timeout: 180000 };
const OFFER = /offer a test audit/g;
const SYSTEM = `${process.platform} node ${process.versions.node.split(".")[0]}`; // as scripts/lanes/history.js writes it

/** A project at "Line reached": its one story above the line is done */
function reached(t) {
  const p = world(t, { n: 1 });
  p.ok("line", "after", "1");
  p.ok("end", "1", "answered", "--why", "built é");
  p.trust = require(path.join(ROOT, "scripts", "lib", "main-checkout.js")).trustDir(p.main);
  fs.mkdirSync(p.trust, { recursive: true });
  p.historyFile = path.join(p.trust, "test-history.json");
  p.seenFile = path.join(p.trust, "test-audit-seen.json");
  /** one orchestrate call of the main conversation → how often it offers; "Line reached" is checked, so no offer is never vacuous */
  p.offers = (...args) => {
    const text = p.ok("orchestrate", ...args);
    assert.match(text, /Line reached/, text);
    return (text.match(OFFER) || []).length;
  };
  return p;
}

const run = (ok, ms, at = "2026-12-01T00:00:00.000Z") => ({ ok, ms, at, fingerprint: "same", system: SYSTEM, lane: "unit" });
const name = (n) => `test/f${n} é.test.js`;
/** `count` files (from `from`), each with 5 green timed runs of `ms` */
const timed = (count, ms, from = 1) => Object.fromEntries(Array.from({ length: count }, (_, at) => [name(from + at), { lane: "unit", runs: Array.from({ length: 5 }, () => run(true, ms)) }]));
/** `count` files, each red then green on the same content; the red at `at` */
const flaky = (count, at) => Object.fromEntries(Array.from({ length: count }, (_, n) => [name(n + 1), { lane: "unit", runs: [run(false, 100, at), run(true, 100)] }]));
const history = (p, files) => fs.writeFileSync(p.historyFile, JSON.stringify({ version: 1, files }));
const soon = () => new Date(Date.now() + 1000).toISOString();
const stored = (p) => assert.ok(fs.existsSync(p.seenFile), "the baseline is stored");

test("journey offer: the first Line reached stores the baseline silently; slower files are offered once", T, (t) => {
  const p = reached(t);
  history(p, timed(10, 10000));
  assert.equal(p.offers(), 0);
  stored(p);
  history(p, timed(10, 13100)); // 31 s and 31% longer
  assert.equal(p.offers(), 1);
  assert.equal(p.offers(), 0, "once per trigger");
});

for (const [what, before, after] of [
  ["25% longer but under 30 s", timed(10, 8000), timed(10, 10500)],
  ["30 s longer but under 25%", timed(10, 20000), timed(10, 23500)],
  ["only 9 files in baseline and history", timed(9, 10000), timed(9, 20000)],
  ["files only in the history", timed(10, 10000), { ...timed(10, 10000), ...timed(5, 60000, 11) }],
]) {
  test(`offer, slower: ${what} gets no line`, T, (t) => {
    const p = reached(t);
    history(p, before);
    p.offers();
    stored(p); // without it the test would pass with no offer built
    history(p, after);
    assert.equal(p.offers(), 0);
  });
}

test("offer, checks on GitHub: 10 green checks 25% slower than the stored median are offered; 9 are not", T, (t) => {
  const p = reached(t);
  const config = path.join(p.main, "trickster.config.json");
  const data = JSON.parse(fs.readFileSync(config, "utf8"));
  fs.writeFileSync(config, JSON.stringify({ ...data, prGate: { ...data.prGate, ci: "github", requiredChecks: ["check (ubuntu-latest)"] } }));
  const checks = (count, seconds) => fs.writeFileSync(path.join(p.state, "runs.jsonl"), Array.from({ length: count }, () =>
    `${JSON.stringify({ kind: "check", on: "github", status: "green", seconds, at: new Date().toISOString(), branch: "feature/x", sha: "a".repeat(40), lanes: [] })}\n`).join(""));
  checks(10, 100);
  assert.equal(p.offers(), 0);
  stored(p);
  checks(9, 200);
  assert.equal(p.offers(), 0, "9 green checks");
  checks(10, 130);
  assert.equal(p.offers(), 1);
});

test("offer, flaky: 3 files red then green after the baseline are offered; 2, or reds from before it, are not", T, (t) => {
  const p = reached(t);
  history(p, flaky(3, "2026-12-01T00:00:00.000Z"));
  p.offers();
  assert.equal(p.offers(), 0, "reds from before the baseline");
  history(p, flaky(2, soon()));
  assert.equal(p.offers(), 0, "2 files");
  history(p, flaky(3, soon()));
  assert.equal(p.offers(), 1);
});

test("offer, nothing measured: the line names the flaky files and no times", T, (t) => {
  const p = reached(t);
  const config = path.join(p.main, "trickster.config.json");
  const data = JSON.parse(fs.readFileSync(config, "utf8"));
  fs.writeFileSync(config, JSON.stringify({ ...data, prGate: { ...data.prGate, ci: "github", requiredChecks: ["check (ubuntu-latest)"] } }));
  p.offers();
  history(p, flaky(3, soon()));
  const text = p.ok("orchestrate");
  assert.match(text, /Checks got slower or flaky \(3 flaky\): offer a test audit/, text);
});

test("offer refused: at session start, in a night run and in Away there is no line and the baseline stays", T, (t) => {
  const p = reached(t);
  history(p, timed(10, 10000));
  p.offers();
  stored(p);
  history(p, timed(10, 20000));
  const seen = fs.readFileSync(p.seenFile, "utf8");
  const refused = (what, ...args) => {
    assert.equal(p.offers(...args), 0, what);
    assert.equal(fs.readFileSync(p.seenFile, "utf8"), seen, `${what}: baseline unchanged`);
  };
  refused("session start", "--no-status");
  const switches = path.join(p.trust, "switches.json");
  fs.writeFileSync(switches, JSON.stringify({ nightRun: { value: "12:00", at: new Date().toISOString(), by: "owner" } }));
  refused("night run");
  fs.rmSync(switches);
  p.git("config", "trickster.mode", "away");
  p.git("config", "trickster.awayUntil", new Date(Date.now() + 3600000).toISOString());
  refused("Away");
  p.git("config", "--unset", "trickster.mode");
  p.git("config", "--unset", "trickster.awayUntil");
  assert.equal(p.offers(), 1, "back with the user: the same numbers are offered");
});

test("offer refused: while a Test audit story is open there is no line and the baseline resets", T, (t) => {
  const p = reached(t);
  history(p, timed(10, 10000));
  p.offers();
  p.ok("idea", "Test audit"); // #2
  p.ok("accept", "2"); // open, below the line
  history(p, timed(10, 20000));
  assert.equal(p.offers(), 0, "open story");
  p.ok("end", "2", "answered", "--why", "audited é");
  assert.equal(p.offers(), 0, "the baseline was reset to the slower times");
  history(p, timed(10, 30000));
  assert.equal(p.offers(), 1, "a new trigger");
});

test("offer, cleanup: a history that is deleted, broken or a link gives no line and the command still ends well", T, (t) => {
  const p = reached(t);
  history(p, timed(10, 10000));
  p.offers();
  stored(p);
  fs.rmSync(p.historyFile);
  assert.equal(p.offers(), 0, "deleted");
  fs.writeFileSync(p.historyFile, "{ broken é");
  assert.equal(p.offers(), 0, "broken");
  fs.rmSync(p.historyFile, { force: true });
  const target = path.join(p.dir, "elsewhere é");
  fs.mkdirSync(target);
  fs.symlinkSync(target, p.historyFile, "junction"); // a junction needs no right on Windows; elsewhere a plain link
  assert.equal(p.offers(), 0, "a link");
});
