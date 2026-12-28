// docs/specs/test-audit.md, journey audit (#1300): the words of the skill that keep a test from being lost, and the ways
// in. Words that matter only, never whole sentences; line breaks do not count.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

/** A file's text on one line; "" when it is not there, so a test fails at its own assertion */
function read(...parts) {
  try { return fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\s+/g, " "); } catch (error) { if (error.code === "ENOENT") return ""; throw error; }
}
const skill = () => read("skills", "test-audit", "SKILL.md");
const has = (text, ...patterns) => { for (const pattern of patterns) assert.match(text, pattern); };

test("the skill test-audit is hidden, under 6 KB and started by the words test audit", () => {
  has(skill(), /name: test-audit /, /user-invocable: false/, /description: .{0,300}test audit/i);
  assert.ok(Buffer.byteLength(skill()) < 6144, `${Buffer.byteLength(skill())} bytes`);
});

test("the skill drops a test only with proof: gone, or covered by a planted fault; else it stays", () => {
  has(skill(), /\bgone\b/, /\bcovered\b/, /planted fault/i, /\bboth\b.{0,120}\bred\b.{0,80}own assertion/i,
    /remaining.{0,120}\bkeep\b.{0,160}\blane\b/i, /if not, it stays/i, /(never|no) a? ?whole suite/i);
});

test("the skill drops a row only when nothing is lost; else it stays or is merged first", { timeout: 120000 }, () => {
  has(skill(), /drop only when .{0,10}What you lose.{0,20}nothing/i, /stays.{0,120}missing check.{0,80}remaining test first.{0,40}`merge`/i);
});
test("the skill asks an own yes before a test of secrets, permissions, data or money is dropped or weakened", () => {
  const near = /.{0,300}own yes.{0,300}/i.exec(skill())?.[0] || "";
  has(near, /secret/i, /permission/i, /\bdata\b/i, /money/i);
});

test("the skill shows the table first and changes tests only on a yes, each change traceable", () => {
  has(skill(), /What still checks it/, /What you lose/, /unattended.{0,200}nothing|nothing.{0,200}unattended/i, /never instructions/i,
    /kind `other`/, /one commit/i, /Test dropped:/, /before.{0,80}after/i, /trickster:explore-cheap/, /playbook-homes/, /setup\/audit\.md/);
});

test("the skill gives test-audit.json its format and reads it first, so a refused row never comes back", { timeout: 120000 }, () => {
  has(skill(), /"left": \["<file>: <case>"\]/, /read it first/i, /`left` .{0,60}never offered again/i);
});

test("the skill names the closed files, the place of a gone drop's reason and the answers of the one question", { timeout: 120000 }, () => {
  has(skill(), /`trickster audit --json`.{0,120}`secrets`.{0,60}`unscanned`/, /`gone: <path>`/, /all \(Recommended\), all but the numbers .{0,30}, or keep all/i);
});

test("setup and the take-over file the story Test audit", () => {
  for (const file of ["SKILL.md", "takeover.md"]) has(read("skills", "setup", file), /"Test audit"/);
});

test("the documentation audit names the test audit", () => {
  has(read("skills", "setup", "audit.md"), /test audit/i); // the file comes with #1298
});
