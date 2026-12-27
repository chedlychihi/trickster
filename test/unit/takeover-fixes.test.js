// Take over (#1212), the fixed words and guards of the review round: the table, the labels, the subagent refusal, the texts.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { refusesAll, allowsAll } = require("../helpers/git-flags");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");

test("the table is the same with and without the found parts, and names the commit pause", () => {
  const { render } = require("../../scripts/takeover/plan");
  const ids = ["agent:.claude/agents/x.md", "rules:CLAUDE.md", "plan:TODO.md", "hook:PreToolUse:Bash:a.js", "mcp:m", "check:unit", "githooks:prepare"];
  const plan = { parts: ids.map((id) => ({ id, do: "retire", why: "old" })), items: [], broken: [] };
  const { labelOf } = require("../../scripts/takeover/survey");
  const found = ids.map((id) => ({ id, label: labelOf(id) }));
  assert.equal(render(plan), render(plan, found));
  for (const name of ["agent `x`", "rules for agents `CLAUDE.md`", "plan file `TODO.md`", "hook `a.js`", "MCP server `m`", "check `unit`"]) assert.ok(render(plan).includes(name), name);
  assert.match(render(plan), /until the setup pull request is merged, no other branch of this clone can commit/i);
});

test("a backtick in a name cannot leave its code span, and the prepare row names the branch without a config", () => {
  const { labelOf, PREPARE } = require("../../scripts/takeover/survey");
  assert.equal(labelOf("agent:.claude/agents/a`b.md"), "agent `a'b`");
  assert.equal(labelOf("hook:PreToolUse:Bash:a`b"), "hook `a'b`");
  assert.match(PREPARE, /a branch without trickster's config chains nothing/);
});

test("a subagent never runs `audit --stories`, as it never runs setup", { timeout: 120000 }, () => {
  for (const tool of ["Bash", "PowerShell"]) {
    refusesAll(["trickster audit --stories", "node bin/trickster.js audit --stories", "trickster audit '--stories'"], tool, /subagent never runs trickster audit --stories/i, true);
    allowsAll(["trickster audit", "trickster audit --check"], tool, true);
    allowsAll(["trickster audit --stories"], tool);
  }
});

test("the texts: way back, scope of the removal commands, settings after the merge, a fetch before the branch", () => {
  const readme = read("README.md");
  const back = readme.slice(readme.indexOf("To remove, in this order:"), readme.indexOf("### Something wrong?"));
  assert.match(back.slice(0, back.indexOf("\n3. ")), /delete `\.trickster\/githooks\/chain\.json`/i);
  assert.match(back, /plugin uninstall trickster@trickster --scope local/);
  assert.match(back, /plugin marketplace remove trickster --scope local/);
  const skill = read("skills", "setup", "takeover.md").replace(/\s+/g, " ");
  assert.match(skill, /fetch again/i);
  assert.match(skill, /setup step 1[\s\S]*step 3/i);
  assert.match(skill, /after the merge[^.]*`settings`/i);
  const spec = read("docs", "specs", "take-over.md");
  assert.match(spec, /\/trickster:settings/);
  assert.match(spec, /install from `main` first/);
  for (const file of ["take-over-data.md", "take-over-builder.md"]) assert.doesNotMatch(read("docs", "specs", file), /listTests|filesOnly|collect-only/, `${file}: no runner's own list is read`);
});
