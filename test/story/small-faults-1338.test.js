// Hotfix #1338: small faults proven by probes, one test each. Real CLI in a temp project (spaces and non-ASCII letters).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, projectTemplate, minimalConfig } = require("../helpers/project");
const { cardText, oldCard } = require("../helpers/card");

const T = { timeout: 120000 };
const template = projectTemplate({ config: minimalConfig({ prGate: { router: { tinyMaxLines: 7 } }, planner: { overlap: "warn" } }) });
test.after(() => template.dispose());

function setup(t) {
  const p = template.copy(t);
  p.cli = (...args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", ...args], { cwd: p.main, env: { ...process.env, TRICKSTER_AGENT: "" }, encoding: "utf8", windowsHide: true, timeout: 90000 });
  const added = p.cli("add", "Cart é total", "--kind", "chore");
  assert.equal(added.status, 0, added.stderr);
  return p;
}

test("1338: the brief of a tiny-route story names the route's line limit", T, (t) => {
  const p = setup(t);
  const file = path.join(p.dir, "card é.md");
  fs.writeFileSync(file, cardText());
  const saved = p.cli("card", "save", "1", file, "--route", "tiny");
  assert.equal(saved.status, 0, saved.stderr);
  const brief = p.cli("card", "brief", "1");
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /^Route: tiny \(at most 7 lines\)$/m);
});

test("1381: card review of an old-shape card names the missing part and the save command", T, (t) => {
  const p = setup(t);
  const file = path.join(p.dir, "card é.md"), stat = path.join(p.dir, "stat.txt");
  fs.writeFileSync(file, oldCard());
  fs.writeFileSync(stat, " src/cart.js | 1 +\n");
  const reviewed = p.cli("card", "review", file, stat);
  assert.equal(reviewed.status, 1, reviewed.stdout);
  assert.match(reviewed.stderr, /no steps table \(\| # \| Change \| File \| Test \|\)[^\n]*trickster story card save <id> <card\.md>/);
});

test("1291: `no picture:` counts at a line or sentence start, behind a list or bold mark; a mention or a quoted rule never does", () => {
  const { noPictureOf } = require("../../scripts/lib/after-picture");
  for (const line of ["no picture: text only", "Built. There is no picture: text only", "- no picture: text only", "- **No picture**: text only", "**no picture: text only**"]) {
    assert.equal(noPictureOf(`DONE\n${line}\nmore`), "no picture: text only", line);
  }
  for (const line of ['a report line "no picture: <reason>", or a note', "(or a line `no picture: <reason>`)", "`no picture:` line", "write no picture: <why>", "no picture:", "This is not a case for no picture: the screen changed and I shot it", "Do not report no picture: shoot it", "a report line **no picture:** <why>", '"**no picture:** reason"', "**no picture:** text only", "no picture: <why>"]) {
    assert.equal(noPictureOf(line), null, line);
  }
});

test("1242: a note of two unquoted words is refused with the quoted form, and nothing is saved", T, (t) => {
  const p = setup(t);
  const refused = p.cli("note", "1", "two", "words");
  assert.equal(refused.status, 1, refused.stdout);
  assert.match(refused.stderr, /trickster story note 1 "two words"/);
  assert.doesNotMatch(p.cli("show", "1").stdout, /\btwo\b/);
  const saved = p.cli("note", "1", "two words", "--by", "you");
  assert.equal(saved.status, 0, saved.stderr);
});

test("1242: help lists first-push", () => {
  assert.match(require("../../scripts/lib/usage").USAGE, /^ {2}first-push\s/m);
});
