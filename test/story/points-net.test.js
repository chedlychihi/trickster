// Journey points-net (#689, docs/specs/stories-stay-true.md and stories-stay-true-data.md): the points of an old story are
// printed with the script's marks, a start is refused until they are checked, and answers are applied only with proof and
// the main conversation's yes. Made-up stories in throwaway projects, a fake codex.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { world, CARD } = require("../helpers/facts-kept");
const { testsLine } = require("../helpers/tests-first-line");
const { fixture, CARD: JOB_CARD } = require("../helpers/codex");
const { twoAtOnce, ROOT } = require("../helpers/project");
const { ago, step, aged, seed, base, lineOf, refusedSaying, CODE } = require("../helpers/points");
const { openStore } = require("../../scripts/story/store");

const T = { timeout: 180000 };

/** A project whose list is `items` */
function project(t, items) {
  const p = seed(world(t), items);
  p.apply = (id, file, ...more) => p.run("points", String(id), "--apply", file, ...more);
  p.applied = (id, file, ...more) => { const done = p.apply(id, file, ...more); assert.equal(done.status, 0, `apply ${id}: ${done.stdout}${done.stderr}`); return done.stdout; };
  /** the Needs-you lines of source `point` */
  p.needs = () => {
    const list = openStore(p.main).read();
    return require("../../scripts/story/needs-you").needsLines(list, list.facts || []).filter((one) => one.source === "point").map((one) => one.text);
  };
  return p;
}
const night = (p) => {
  const trust = require(path.join(ROOT, "scripts", "lib", "main-checkout.js")).trustDir(p.main);
  fs.mkdirSync(trust, { recursive: true });
  fs.writeFileSync(path.join(trust, "switches.json"), JSON.stringify({ nightRun: { value: "12:00", at: new Date().toISOString(), by: "owner" } }));
};
const away = (p) => {
  p.git("config", "trickster.mode", "away");
  p.git("config", "trickster.awayUntil", new Date(Date.now() + 3600000).toISOString());
};

/** A made-up copy of an old story's lines: 1-3 are the old plan, 9 and 12 say the same */
const OLD = ["Spec: docs/specs/totals-é.md", "Tests first: test/totals.test.js", "Build, review, ship", "Show the total in the cart", "Keep the cart after a reload",
  "Name the currency", "Refuse a negative amount", "Round to two places", "Warn when the cart is full", "Log every refund", "Sort the lines by name", "warn   when the CART is full"];

test("points prints each due point with the script's marks, a story without lines as its own point, and writes nothing", T, (t) => {
  const p = project(t, [aged(84, OLD), aged(85, [])]);
  const before = fs.readFileSync(p.pointsFile, "utf8");
  const out = p.ok("points", "84");
  for (const n of [1, 2, 3]) assert.match(lineOf(out, `84.${n}`), /old plan/, out);
  for (const n of [9, 12]) assert.match(lineOf(out, `84.${n}`), /twice/, out);
  assert.match(lineOf(out, "84.4"), /Show the total in the cart/, out);
  assert.doesNotMatch(lineOf(out, "84.4"), /old plan|twice|ended/, out);
  assert.ok(p.ok("points").includes("85.0"), "a story without lines is one point");
  assert.equal(fs.readFileSync(p.pointsFile, "utf8"), before, "points writes nothing");
});

test("due points refuse the starts and card save until answered; a fix round and a recovered start are never refused", T, (t) => {
  const p = project(t, [aged(1, ["Show the total", "Name the currency"]), aged(2, ["Round to two places"])]);
  twoAtOnce([p.main, p.wt], "test-writer");
  const card = path.join(p.dir, "card é.md");
  fs.writeFileSync(card, JOB_CARD);
  // main prints a story by its name: "Story 1 é (#1)"
  const message = /Blocked: 2 points of (?:Story 1 é \(#1\)|#1) were not checked for 27 days: trickster story points 1(?!\d)/;
  for (const role of ["spec-reviewer", "test-writer", "builder"]) {
    const done = p.start(role, CARD(1));
    assert.equal(done.status, 2, `${role} started over unchecked points: ${done.stdout}${done.stderr}`);
    assert.match(done.stderr, message);
  }
  const saved = p.run("card", "save", "1", card);
  assert.notEqual(saved.status, 0, saved.stdout);
  assert.match(saved.stderr, message);
  assert.equal(p.factsOf("agent-started", 1).length, 0);

  // a start whose record was lost: the finished agent's fact is still recorded, and the story is then in work
  const lost = p.agent("test-writer", "t-lost");
  lost.brief(CARD(2));
  assert.equal(lost.stop(testsLine(p)).status, 0);
  assert.equal(p.factsOf("tests-written", 2).length, 1, "a recovered start records its facts");
  const fix = p.start("builder", CARD(2));
  assert.equal(fix.status, 0, `a fix round: ${fix.stderr}`);

  // a file with only `open` and --yes none: saved, and the start goes on
  p.applied(1, p.answers("1.1 open", "1.2 open"), "--yes", "none");
  assert.deepEqual(p.item(1).steps.map((one) => [one.done, Boolean(one.checkedAt)]), [[false, true], [false, true]]);
  for (const role of ["spec-reviewer", "test-writer", "builder"]) {
    const done = p.start(role, CARD(1));
    assert.equal(done.status, 0, `${role} after the check: ${done.stderr}`);
  }
  p.ok("card", "save", "1", card);
});

test("a Codex job on due points is refused and starts nothing", T, (t) => {
  const p = fixture(t);
  p.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => ({ ...one, addedAt: ago(27) })) } }));
  // its tests are old too: a fresh tests-written fact would mean the story is in work
  const facts = p.store.factsFile;
  fs.writeFileSync(facts, fs.readFileSync(facts, "utf8").replace(/"ts":"[^"]+"/g, `"ts":"${ago(27)}"`));
  const done = p.run(["run", "1"]);
  assert.notEqual(done.status, 0, done.stdout);
  assert.match(done.stdout + done.stderr, /1 points? of #1 (was|were) not checked for 27 days: trickster story points 1/);
  assert.equal(openStore(p.main).read().facts.filter((fact) => fact.kind === "codex-started").length, 0);
});

test("apply refuses code that is not on the base, a missing answer and two copies both twice; without --yes it writes nothing", T, (t) => {
  const p = project(t, [aged(1, ["Show the total", "Name the currency", "Name the currency"])]);
  base(p);
  const before = fs.readFileSync(p.pointsFile, "utf8");
  refusedSaying(p.apply(1, p.answers('1.1 built src/value.js: "const total = items.length + 1;"', "1.2 open", "1.3 open")), /1\.1/);
  refusedSaying(p.apply(1, p.answers("1.1 open", "1.2 open")), /1\.3/);
  refusedSaying(p.apply(1, p.answers("1.1 open", "1.2 twice 1.3", "1.3 twice 1.2")), /1\.[23]/);
  assert.equal(fs.readFileSync(p.pointsFile, "utf8"), before, "a refusal changes nothing");
  const printed = p.applied(1, p.answers(`1.1 built src/value.js: "${CODE}"`, "1.2 open", "1.3 open"));
  assert.ok(printed.includes("Show the total") && printed.includes(CODE), `point and code side by side:\n${printed}`);
  assert.equal(fs.readFileSync(p.pointsFile, "utf8"), before, "without --yes nothing is written");
});

test("--yes ticks only the named built points with the base commit; marks need no line; a story is never ended by built", T, (t) => {
  const p = project(t, [aged(1, ["Show the total", "Sum the cart", "Spec: docs/specs/totals.md"]), aged(2, [])]);
  const commit = base(p);
  p.applied(1, p.answers(`1.1 built src/value.js: "${CODE}"`, `1.2 built src/value.js: "${CODE}"`), "--yes", "1");
  assert.deepEqual([p.stepOf(1, 1).done, p.stepOf(1, 1).commit], [true, commit]);
  assert.equal(p.stepOf(1, 2).done, false, "not named: stays open");
  assert.ok(p.stepOf(1, 3).resolution && p.stepOf(1, 3).resolution.kind !== "done", "its mark is its answer: old, dropped");
  const out = p.applied(2, p.answers(`2.0 built src/value.js: "${CODE}"`), "--yes", "0");
  assert.match(out, /trickster story end 2 answered --why/);
  assert.equal(p.item(2).resolution ?? null, null, "the story stays open");
  assert.ok(p.item(2).checkedAt, "the check is kept on the story");
});

test("an agent cannot apply answers", T, (t) => {
  const p = project(t, [aged(1, ["Show the total"])]);
  const file = p.answers("1.1 old no longer wanted");
  const before = fs.readFileSync(p.pointsFile, "utf8");
  const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "points", "1", "--apply", file],
    { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: "builder" } });
  refusedSaying(done, /agent|main conversation/i);
  assert.equal(fs.readFileSync(p.pointsFile, "utf8"), before);
});

for (const [name, leave] of [["a night run", night], ["Away", away]]) {
  test(`in ${name} old is only a proposal and twice is written`, T, (t) => {
    const p = project(t, [aged(1, ["Show the total", "Name the currency", "Say the currency"])]);
    leave(p);
    p.applied(1, p.answers("1.1 old the cart is gone", "1.2 open", "1.3 twice 1.2"), "--yes", "none");
    const first = p.stepOf(1, 1);
    assert.deepEqual([first.done, first.resolution ?? null, Boolean(first.checkedAt)], [false, null, true]);
    assert.ok((p.item(1).log || []).some((entry) => entry.type === "proposal" && entry.text.includes("the cart is gone")), JSON.stringify(p.item(1).log));
    assert.ok(p.stepOf(1, 3).resolution, "twice is written");
    assert.match(p.ok("show", "1"), /History[\s\S]*1\.2/, "it names the one that stays");
  });
}

const mark = { at: ago(1), by: "claude", type: "decision", kind: "decision", source: "their words é", text: "what é", firstRound: true }; // #1406: a night builder start

test("a folded wish is never answered old; unclear stands in Needs you, the story stays next at night and a look keeps the question", T, (t) => {
  const wish = step(2, "from #9: A wish é", 27, { from: 9 });
  const source = aged(9, [], 27, { doneAt: ago(1), resolution: { kind: "put into", to: 1, by: "you", at: ago(1) } });
  const p = project(t, [aged(1, [step(1, "Show the total"), wish], 27, { log: [mark] }), source]);
  const before = fs.readFileSync(p.pointsFile, "utf8");
  refusedSaying(p.apply(1, p.answers("1.1 open", "1.2 old no longer wanted")), /1\.2|wish/);
  assert.equal(fs.readFileSync(p.pointsFile, "utf8"), before);

  p.ok("line", "after", "1");
  p.applied(1, p.answers("1.1 unclear Is the total with tax?", "1.2 open"), "--yes", "none");
  const asked = () => p.needs().some((text) => text.includes("unclear point 1.1: Is the total with tax?"));
  assert.ok(asked(), p.needs().join("\n"));
  assert.equal(p.item(1).needs, null, "never in the story's needs text");
  night(p);
  assert.match(p.ok("orchestrate", "--no-status"), /next: #1(?!\d)/);
  const look = openStore(p.main).record({ story: "1", kind: "look-asked", by: "claude", via: "tool", data: {} });
  assert.equal(look.error, undefined, String(look.error));
  assert.ok(asked(), "a look does not replace the question");
  p.ok("step", "drop", "1.1", "--why", "asked and answered é");
  assert.ok(!asked(), "the question goes with its point");
  const done = p.start("builder", CARD(1));
  assert.equal(done.status, 0, `unclear does not hold the start: ${done.stderr}`);
});

test("--unread marks all as looked at and still open, logs not read, and the start goes on", T, (t) => {
  const p = project(t, [aged(1, ["Show the total", "Name the currency"], 27, { log: [mark] })]);
  night(p);
  p.ok("points", "1", "--apply", "--unread");
  assert.deepEqual(p.item(1).steps.map((one) => [one.done, one.resolution ?? null, Boolean(one.checkedAt)]), [[false, null, true], [false, null, true]]);
  assert.match(p.ok("show", "1", "--full"), /not read/);
  const done = p.start("builder", CARD(1));
  assert.equal(done.status, 0, done.stderr);
});

test("show lists open points first and ended ones under History with commit or reason; a punch list has no point", T, (t) => {
  const p = project(t, [aged(1, ["Show the total", "Sum the cart", "Name the currency"]), aged(3, ["A small thing"], 27, { title: "Punch list: cart" })]);
  const commit = base(p);
  p.applied(1, p.answers(`1.1 built src/value.js: "${CODE}"`, "1.2 old the cart is gone", "1.3 open"), "--yes", "1");
  const shown = p.ok("show", "1");
  const [open, history = ""] = shown.split(/^\s*History/m);
  assert.ok(open.includes("Name the currency") && !open.includes("Show the total") && !open.includes("Sum the cart"), shown);
  assert.ok(history.includes("Show the total") && history.includes(commit.slice(0, 7)), shown);
  assert.ok(history.includes("Sum the cart") && history.includes("the cart is gone"), shown);
  assert.doesNotMatch(p.ok("points"), /(^|\D)3\.\d/m);
});

test("in Away a twice naming another story's point is only a proposal", T, (t) => {
  const p = project(t, [aged(1, ["Show the total"]), aged(2, ["Display the total"])]);
  away(p);
  p.applied(1, p.answers("1.1 twice 2.1"), "--yes", "none");
  const line = p.stepOf(1, 1);
  assert.deepEqual([line.done, line.resolution ?? null, Boolean(line.checkedAt)], [false, null, true]);
  assert.ok((p.item(1).log || []).some((entry) => entry.type === "proposal" && entry.text.includes("twice 2.1")), JSON.stringify(p.item(1).log));
});
