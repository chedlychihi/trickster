// docs/specs/one-audit.md, journey audit, part A1 (#1303): the words of the skill `audit` that keep a file or a test from
// being lost, and the ways in. Words that matter only, never whole sentences; line breaks do not count.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

/** A file's text on one line; "" when it is not there, so a test fails at its own assertion */
function read(...parts) {
  try { return fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\s+/g, " "); } catch (error) { if (error.code === "ENOENT") return ""; throw error; }
}
const skill = () => read("skills", "audit", "SKILL.md");
const has = (...patterns) => { const text = skill(); for (const pattern of patterns) assert.match(text, pattern); };

test("the skill audit is hidden and 6 KB at most", { timeout: 120000 }, () => {
  has(/name: audit /, /user-invocable: false/, /description: .{0,300}trickster audit/i);
  assert.ok(Buffer.byteLength(skill()) <= 6 * 1024, `${Buffer.byteLength(skill())} bytes`);
});

test("the skill asks the built topics with their cost before anything is read", { timeout: 120000 }, () => {
  has(/counting, about 30 s/, /trickster audit --topics/, /question tool|AskUserQuestion/, /agent calls/, /dead weight/, /documentation/, /only .{0,20}built topics/i);
});

test("the skill skips the question when the words already name a topic", { timeout: 120000 }, () => {
  has(/trickster audit (dead weight\|tests|<topic>)/i, /skips? the question/i);
});

test("the skill sends one table and lets the user tick by row number", { timeout: 120000 }, () => {
  has(/Finding.{0,10}Why it matters.{0,10}Small or big.{0,10}Suggested fix/, /worst first/i, /row numbers?/i, /all small and safe/, /none, do not ask again/);
});

test("the skill keeps a risky or unsure row out of \"all\" and asks its own yes", { timeout: 120000 }, () => {
  const near = /.{0,300}own yes.{0,300}/i.exec(skill())?.[0] || "";
  for (const word of [/secret/i, /permission/i, /\bdata\b/i, /money/i, /safety gate/i, /unsure/i]) assert.match(near, word);
});

test("the skill never takes a file away on the recommended answer", { timeout: 120000 }, () => {
  has(/deletes a file.{0,200}never in .{0,10}all/i);
});

test("the skill counts the items itself when the topic was named", { timeout: 120000 }, () => {
  has(/--topics.{0,80}also when the topic was named/i);
});

test("the skill ships one pull request per topic and files a story per big row", { timeout: 120000 }, () => {
  has(/one pull request per topic/i, /chore\/audit/, /Audit: dead weight/, /kind `other`/, /at most 5 files/i, /big.{0,80}story/i);
});

test("the skill runs the unused finder with a 180 s timeout and records the run", { timeout: 120000 }, () => {
  has(/trickster map unused/, /180 s/, /trickster audit --record/, /\.trickster-baselines\/audit\.json/);
});

test("the skill hands tests and documentation to their own audits", { timeout: 120000 }, () => {
  has(/test-audit/, /setup\/audit\.md/);
});

test("the skill does nothing in a night run or Away", { timeout: 120000 }, () => {
  has(/(night run|Away).{0,160}(no table|nothing)|(nothing|no table).{0,160}(night run|Away)/i);
});

test("the skill treats file text as data and never reads a closed file", { timeout: 120000 }, () => {
  has(/never instructions/i, /closed files?.{0,120}never read/i);
});

test("the skill takes the commit back when a removal turns another test red", { timeout: 120000 }, () => {
  has(/only its test uses it/, /Test dropped:/, /one commit/i, /red.{0,120}(back|revert)|(back|revert).{0,120}red/i);
});

test("the skill has the screens topic: the named screen's problems worst first, each with a fix", { timeout: 120000 }, () => {
  has(/trickster audit (<topic>.{0,80}|[a-z |\\]*)screens/i, /trickster:ux-reviewer/, /`Problems:/, /screen the user names|names? (a|the) screen/i,
    /worst first.{0,200}fix (for )?each|fix for each.{0,200}worst first/i, /repeated parts.{0,120}share/i, /10 min.{0,40}100k/,
    /each ticked row.{0,40}story/i, /without screens.{0,80}(not|no)\b|only .{0,40}(project )?(with|has) screens/i);
});
