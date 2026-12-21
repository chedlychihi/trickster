// Regroup (docs/specs/draft-way.md, values 8 to 10, Test plan "Journey regroup-texts", story #944): the new skill `regroup` exists and
// prints, names its three triggers, one table, one question and the order after the yes, and `list.md` and the skills list name it.
// Each check is a stable word, never a whole sentence. Read-only tests of this checkout's files; the one child (`trickster rule`) ends first.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const flat = (text) => text.replace(/\s+/g, " ");
const SKILL = ["skills", "regroup", "SKILL.md"];

test("skills/regroup/SKILL.md exists with its name and a 'Use when' description, 90 lines at most, and `trickster rule skill:regroup` prints it", { timeout: 120000 }, () => {
  assert.ok(fs.existsSync(path.join(ROOT, ...SKILL)), "skills/regroup/SKILL.md exists");
  const text = read(...SKILL);
  assert.match(text, /^---\nname: regroup\ndescription: "?Use when/);
  assert.ok(text.trimEnd().split("\n").length <= 90, "90 lines at most");
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "rule", "skill:regroup"], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /regroup/i);
  assert.match(run.stdout, /table/i);
});

test("the skill names its three triggers, once per area, every open story read in full, and that a subagent never regroups", { timeout: 120000 }, () => {
  const text = flat(read(...SKILL));
  assert.match(text, /three or more open stories/i);
  assert.match(text, /redesign|rewrite/i);
  assert.match(text, /owner asks/i);
  assert.match(text, /once per area/i);
  assert.match(text, /in full/i);
  assert.match(text, /with its log/i);
  assert.match(text, /subagent never/i);
});

test("the skill's proposal is one table with at most 7 parts and one question; nothing moves before the yes", { timeout: 120000 }, () => {
  const text = flat(read(...SKILL));
  assert.match(text, /one table/i);
  assert.match(text, /at most 7 parts/i);
  assert.match(text, /already solved|solved/i);
  assert.match(text, /yes, or what should change/i);
  assert.match(text, /nothing (is )?moved? before the yes/i);
  assert.match(text, /unattended[^.]{0,80}(waits|proposal)/i);
  assert.match(text, /not now/i);
  assert.match(text, /renamed, never copied|never copied/i);
});

test("after the yes the order is: main story and parts, the owner's words, open steps, the old stories closed, a last look; a story in progress is never closed", { timeout: 120000 }, () => {
  const text = read(...SKILL);
  let at = 0;
  for (const marker of ["story add", "accept", "--main", "decision", "moved --to", "dropped", "last look"]) {
    const found = text.indexOf(marker, at);
    assert.ok(found >= 0, `${marker} comes in the order`);
    at = found + marker.length;
  }
  assert.match(flat(text), /in progress is never closed/i);
  assert.match(flat(text), /200 characters/i);
});

test("skills/orchestrate/list.md and the skills list name the skill", { timeout: 120000 }, () => {
  assert.match(read("skills", "orchestrate", "list.md"), /regroup/);
  assert.match(read("skills", "skills", "SKILL.md"), /regroup/);
});
