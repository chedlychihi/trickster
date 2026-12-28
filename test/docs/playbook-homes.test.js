// #1298 (docs/features/how-trickster-learns.md, Test plan, journey homes): the one table of homes and the texts that bring an area rule
// to the agents. Stable words only, never a whole sentence. The pointers at the table are held by the tests that held the old
// tables (install/playbooks, unit/root-cause-first, unit/retro-intake-hooks); the new doc places by unit/doc-growth.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, minimalConfig } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const flat = (text) => text.replace(/\s+/g, " ");
const rule = () => read("rules", "playbook-homes.md");

// row number (index + 1) -> what names its home
const HOMES = [/deleted/i, /agent-traps/, /CLAUDE\.md/, /owner playbook/i, /taste\.md/, /\.claude\/agents\//, /\.claude\/rules\//, /team playbook/i];

test("rule playbook-homes sorts its nine homes, the first that fits: rows 1 to 8 (row 9: install/setup-sweep)", { timeout: 120000 }, () => {
  const text = rule();
  assert.match(flat(text), /first (row|one) that fits/i);
  HOMES.forEach((home, index) => {
    const row = new RegExp(`^\\|\\s*${index + 1}\\s*\\|.*$`, "m").exec(text)?.[0] ?? "";
    assert.match(row, home, `row ${index + 1}`);
  });
});

test("rule playbook-homes holds the clean-up's safety steps", { timeout: 120000 }, () => {
  const text = flat(rule());
  assert.match(text, /new home.{0,80}before|before.{0,80}(remov|leav|delet)|write before remove/i, "write before remove");
  assert.match(text, /without a yes|only (on|after) .{0,30}yes/i, "nothing without a yes");
  assert.ok(text.includes("<!-- sorted"), "the sorted comment");
  assert.ok(text.includes("docs/playbook-sort"), "the branch");
  assert.match(text, /no second/i, "an open clean-up is named, no second one starts");
  assert.match(text, /unattended.{0,200}nothing moves/i);
});

for (const file of ["agents/builder.md", "agents/test-writer.md", "agents/card-reviewer.md", "agents/ci-fixer.md", "skills/orchestrate/job-card.md"]) {
  test(`${file} reads the area rules whose paths match the job`, { timeout: 120000 }, () => {
    assert.match(flat(read(...file.split("/"))), /\.claude\/rules.{0,80}paths:/);
  });
}

test("a risky line needs its own yes in every use of the table: the rule says so", { timeout: 120000 }, () => {
  assert.match(flat(rule()), /move all.{0,200}own yes|own yes.{0,200}move all/i);
});

test("a Codex job's rules name the area rules whose paths match", { timeout: 120000 }, () => {
  const { rules } = require("../../scripts/story/card-rules");
  assert.match(flat(rules("codex", { root: ROOT, config: minimalConfig() })), /\.claude\/rules.{0,80}paths:/);
});
