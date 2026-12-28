// #1190 (docs/features/how-trickster-learns.md; docs/features/how-trickster-learns.md "Value 2"): `retro gather` writes a file the retro role
// can read, and counts every merge where base and live are one branch.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { intake } = require("../helpers/retro-intake");

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const HOUR = 3600000;
const START = Date.now() - 48 * HOUR;
const at = (n) => new Date(START + n * 1000).toISOString();

/** 1,296 open entries in 40 groups (signal, subject) over 8 stories: every entry of group g counts g + 1 */
function seed(p) {
  const file = path.join(p.state, "stories.json");
  const list = read(file);
  const items = Array.from({ length: 8 }, (_, n) => ({ ...list.items[0], id: n + 1, title: `Story ${n + 1} é`, log: [] }));
  for (let n = 0; n < 1296; n++) {
    const g = n % 40;
    items[Math.floor(n / 40) % 8].log.push({ at: at(n), by: "hook", type: "retro", signal: "correction", subject: `subject ${g}`, text: `cause ${n}`, evidence: `evidence ${n}`, count: g + 1, lastAt: at(n) });
  }
  fs.writeFileSync(file, JSON.stringify({ ...list, next: 9, items }));
}

test("gather also writes to-read.json: the 20 groups with the highest summed count, and close still closes the full list", { timeout: 120000 }, (t) => {
  const p = intake(t);
  seed(p);
  const said = p.ok("retro", "gather");
  assert.ok(said.includes("to-read.json"), `gather prints the path: ${said}`);
  const small = read(path.join(p.state, "retros", "to-read.json"));
  const full = p.gathered();
  assert.equal(full.problems.length, 1296, "gathered.json keeps every entry");
  assert.deepEqual(Object.keys(small).sort(), Object.keys(full).sort());
  assert.deepEqual({ ...small, problems: 0 }, { ...full, problems: 0 }, "the rest is the same content");
  const groups = Array.from({ length: 40 }, (_, g) => {
    const mine = Array.from({ length: 1296 }, (_, n) => n).filter((n) => n % 40 === g);
    return { g, newest: mine.at(-1), count: mine.length * (g + 1) };
  }).sort((a, b) => b.count - a.count).slice(0, 20);
  assert.deepEqual(small.problems.map((one) => [one.signal, one.subject, one.count]), groups.map((one) => ["correction", `subject ${one.g}`, one.count]));
  for (const [i, problem] of small.problems.entries()) {
    const { newest } = groups[i];
    assert.deepEqual(Object.keys(problem).sort(), ["cause", "count", "evidence", "lastAt", "lessons", "signal", "stories", "subject"]);
    assert.deepEqual([problem.lastAt, problem.cause, problem.evidence], [at(newest), `cause ${newest}`, `evidence ${newest}`]);
    assert.equal(new Set(problem.stories.map(Number)).size, 5, "the first 5 of its 8 stories");
  }
  const findings = path.join(p.dir, "findings.json");
  const finding = (n) => ({ id: `f${n}`, title: `Finding ${n}`, evidence: n === 1 ? full.problems.map((one) => one.lesson) : ["a number"], proposal: `Do ${n}`, metric: "problems" });
  const sections = Object.fromEntries(["lifecycle", "parallelism", "kept", "missing", "inconsistencies"].map((name) => [name, [{ line: "none found" }]]));
  fs.writeFileSync(findings, JSON.stringify({ findings: [1, 2, 3, 4, 5].map(finding), sections, numbers: {} }));
  p.ok("retro", "report", "--findings", findings, "--date", "2026-12-01");
  assert.match(p.ok("retro", "close", "--report", path.join(p.state, "retros", "2026-12-01.json")), /: 1296 problems closed, 0 left open/);
});

test("mergesPerDay counts every merge where base and live are one branch", { timeout: 120000 }, (t) => {
  const p = intake(t, { config: { branches: { base: "main", live: "main" } } });
  const merged = [1, 2, 3].map((number) => ({ number, title: `PR ${number}`, state: "MERGED", baseRefName: "main", createdAt: at(0), mergedAt: at(number) }));
  fs.writeFileSync(path.join(p.dir, "prs.json"), JSON.stringify(merged));
  p.ok("retro", "gather", "--since", new Date(Date.now() - 72 * HOUR).toISOString());
  assert.equal(p.gathered().delivery.merged, 3);
  assert.equal(p.gathered().numbers.mergesPerDay, 1);
});
