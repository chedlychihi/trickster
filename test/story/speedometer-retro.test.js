// #1178 (docs/specs/speedometer.md, Test plan "Retro"; values 7-9): gather for one period, the trend's marks and the
// metrics a finding may aim at. The spec names no key of the new numbers: they are found by its own words
// (right first, rework, avoidable) among the numbers gather did not have before.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S = require("../helpers/speedometer");

const { world, mergedStory, span, verdict, fact, shipped } = S;
const DAY = 24 * 60;
const day = (ago) => new Date(Date.now() - ago * DAY * S.MIN).toISOString().slice(0, 10);
const NO_MARK = ["mergesPerDay", "releasesPerWeek", "throughput", "leadMedian", "medianTotal", "restoreMinutes", "readyWaitMax"];
const BEFORE = [...NO_MARK, "changeFailurePct", "wipMax", "buildersMax", "buildersAvg", "reopened", "playbookFixes", "problems", "problemRepeats", "expired", "promoted"];
const SECTIONS = Object.fromEntries(["lifecycle", "parallelism", "kept", "missing", "inconsistencies"].map((name) => [name, [{ line: "none found" }]]));

/** Three periods: 25 days ago 4 stories; 15 days ago 5 right the first time; 5 days ago stories 201-205, 2 of 5 right, waiting 10 to 50 min for a place */
function periods(t) {
  const items = [], events = [];
  const add = (id, daysAgo, at, { wait = 0, changes = false } = {}) => {
    const base = daysAgo * DAY - at * 120;
    items.push(mergedStory(id, base - 100));
    for (let from = 0; from < wait; from += 10) events.push(fact(base, id, from, "capped", { cap: "inFlight" }));
    events.push(...span(base, id, "builder", wait, wait + 20));
    if (changes) events.push(verdict(base, id, wait + 20, "CHANGES", "a"), ...span(base, id, "builder", wait + 20, wait + 30));
    events.push(verdict(base, id, wait + 30, "APPROVED", "b"), ...shipped(base, id, wait + 30, wait + 35));
  };
  for (let n = 1; n <= 4; n++) add(100 + n, 25, n);
  for (let n = 1; n <= 5; n++) add(150 + n, 15, n);
  for (let n = 1; n <= 5; n++) add(200 + n, 5, n, { wait: n * 10, changes: n > 2 });
  const p = world(t, items);
  p.log(events);
  p.gather = (from, to) => {
    const file = path.join(p.dir, `gathered ${from}.json`);
    p.ok("retro", "gather", "--since", day(from), ...(to === undefined ? [] : ["--until", day(to)]), "--out", file);
    return JSON.parse(fs.readFileSync(file, "utf8"));
  };
  return p;
}

/** The three share keys among the new numbers, and the rest of the new ones */
function shares(numbers) {
  const fresh = Object.keys(numbers).filter((key) => !BEFORE.includes(key));
  const one = (pattern) => { const found = fresh.filter((key) => pattern.test(key)); assert.equal(found.length, 1, `one number matching ${pattern} among ${JSON.stringify(fresh)}`); return found[0]; };
  return { right: one(/right|first/i), rework: one(/rework/i), avoidable: one(/avoid/i), rest: fresh.filter((key) => !/right|first|rework|avoid/i.test(key)) };
}

test("retro: gather gives one period, so two runs compare; under 5 merged stories it says so; the biggest avoidable wait names its longest stories", { timeout: 120000 }, (t) => {
  const p = periods(t);
  const before = p.gather(20, 10), after = p.gather(10), few = p.gather(28, 22);
  assert.ok(before.speed && after.speed, "gathered.speed");
  assert.match(JSON.stringify(few.speed), /too few stories/);
  assert.doesNotMatch(JSON.stringify(before.speed), /too few/);
  const key = shares(before.numbers);
  assert.ok(before.numbers[key.right] > 0);
  assert.ok(Math.abs(after.numbers[key.right] / before.numbers[key.right] - 0.4) < 0.02, `2 of 5 against 5 of 5: ${after.numbers[key.right]} / ${before.numbers[key.right]}`);
  assert.equal(before.numbers[key.rework], 0);
  assert.ok(after.numbers[key.rework] > 0);
  assert.equal(before.numbers[key.avoidable], 0);
  assert.ok(after.numbers[key.avoidable] > 0);
  const speed = JSON.stringify(after.speed);
  assert.match(speed, /place|capped/i, "the biggest avoidable cause");
  for (const id of [203, 204, 205]) assert.match(speed, new RegExp(`\\b${id}\\b`), `story ${id} waited longest`);
  for (const id of [201, 202]) assert.doesNotMatch(speed, new RegExp(`\\b${id}\\b`), `story ${id} is not among the three longest`);
  assert.doesNotMatch(speed, /builder|code-reviewer|Claude|Sonnet|Opus/, "no name of a role or model");
});

test("retro: the trend marks quality and shares, never speed; a finding may not aim at speed; an old pick on it shows no verdict", { timeout: 120000 }, (t) => {
  const p = periods(t);
  const key = shares(p.gather(10).numbers);
  const timed = [...NO_MARK, ...key.rest];
  const numbers = (value) => Object.fromEntries([...timed, key.right, key.rework, key.avoidable, "reopened"].map((name) => [name, value]));
  const finding = (metric) => (n) => ({ id: `f${n}`, title: `Finding ${n}`, evidence: ["x"], proposal: `Do ${n}`, ...(n === 1 ? { metric } : {}) });
  const report = (date, metric, value) => {
    const file = path.join(p.dir, "findings.json");
    fs.writeFileSync(file, JSON.stringify({ findings: [1, 2, 3, 4, 5].map(finding(metric)), sections: SECTIONS, numbers: numbers(value) }));
    return p.run("retro", "report", "--findings", file, "--date", date);
  };
  for (const metric of timed) {
    const refused = report("2026-10-02", metric, 1);
    assert.equal(refused.status, 1, `a finding aimed at ${metric} is refused`);
    assert.match(refused.stderr, new RegExp(metric));
  }
  const retros = path.join(p.state, "retros");
  fs.mkdirSync(retros, { recursive: true });
  fs.writeFileSync(path.join(retros, "2026-10-01.json"), JSON.stringify({ date: "2026-10-01", numbers: numbers(20), picks: [{ id: "old-speed", metric: "medianTotal" }, { id: "old-share", metric: key.rework }] }));
  const done = report("2026-10-08", key.right, 10);
  assert.equal(done.status, 0, done.stderr);
  const made = JSON.parse(fs.readFileSync(path.join(retros, "2026-10-08.json"), "utf8"));
  assert.equal(made.trend[key.right], "worse", "right the first time: more is better");
  assert.equal(made.trend[key.rework], "better");
  assert.equal(made.trend[key.avoidable], "better");
  assert.equal(made.trend.reopened, "better", "the other numbers keep their mark");
  for (const name of timed) assert.ok(!["better", "worse"].includes(made.trend[name]), `${name} has no mark: ${made.trend[name]}`);
  const page = path.join(p.dir, "page.html");
  p.ok("retro", "page", "--report", path.join(retros, "2026-10-08.json"), "--out", page);
  const html = fs.readFileSync(page, "utf8");
  assert.match(html, /old-share helped/);
  assert.match(html, /old-speed/);
  assert.doesNotMatch(html, /old-speed (helped|did not help)/);
});
