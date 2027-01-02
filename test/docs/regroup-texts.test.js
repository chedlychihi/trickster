// #1492 part B (docs/specs/planning-gets-simpler.md): skill `regroup` is gone into the one planning step; `plan.md` takes its
// safe order. Read-only tests of this checkout's files; the one child (`trickster rule`) ends first.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const flat = (text) => text.replace(/\s+/g, " ");
const PLAN = ["skills", "orchestrate", "plan.md"];

test("#1492 B: skills/regroup is gone and `trickster rule skill:regroup` refuses", { timeout: 120000 }, () => {
  assert.equal(fs.existsSync(path.join(ROOT, "skills", "regroup")), false, "skills/regroup is deleted");
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "rule", "skill:regroup"], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(run.status, 1, run.stdout);
});

test("#1492 B: plan.md proposes one table for the whole list, and nothing moves before the yes", { timeout: 120000 }, () => {
  const text = flat(read(...PLAN));
  assert.match(text, /one table/i);
  assert.match(text, /one question/i);
  assert.match(text, /nothing (is )?moved? before the yes/i);
  assert.match(text, /unattended[^.]{0,80}(waits|proposal)/i);
});

test("#1492 B: plan.md holds the safe merge order after the yes, and a story in progress is never closed", { timeout: 120000 }, () => {
  const text = read(...PLAN);
  let at = 0;
  for (const marker of ["story add", "accept", "decision", "step move", "dropped", "last look"]) {
    const found = text.indexOf(marker, at);
    assert.ok(found >= 0, `${marker} comes in the order`);
    at = found + marker.length;
  }
  assert.match(flat(text), /in progress is never closed/i);
  assert.match(flat(text), /200 characters/i);
  assert.match(text, /Start check/);
});

test("#1492 B: the sweep, plan.md's When and every mention of skill regroup are gone from orchestrate", { timeout: 120000 }, () => {
  assert.doesNotMatch(read(...PLAN), /^## When$/m);
  const dir = path.join(ROOT, "skills", "orchestrate");
  const found = fs.readdirSync(dir).filter((file) => /^## The sweep$|\bskill `regroup`/m.test(read("skills", "orchestrate", file)));
  assert.deepEqual(found, []);
});
