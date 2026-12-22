// #1025, gates and approvals: real CLI, store, judge and gates; only Codex is a fake Node script. No reviewer agent starts.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("../helpers/project");
const { put } = require("../helpers/lanes");
const { answer, say, fixture } = require("../helpers/codex-reviews");

test("two simultaneous runs write only one verdict per role and sha", { timeout: 120000 }, async (t) => {
  const p = fixture(t); p.fake(answer(), "const end = Date.now() + 300; while (Date.now() < end) {}");
  const done = await Promise.all([p.later(), p.later()]);
  assert.ok(done.some(x => x.status === 0), done.map(say).join("\n")); assert.equal(p.facts().length, 1);
});

test("branches changing reviewer or gate code refuse before Codex, including renames and deletions", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  for (const file of ["agents/new.md", "rules/new.md", "skills/new.md", "hooks/new.js", "scripts/codex/new.js", "scripts/hooks/new.js",
    "scripts/story/new.js", "scripts/ship/new.js", "scripts/lib/new.js", ".claude/new.md", ".trickster/new.md", "AGENTS.md", "CLAUDE.md", "trickster.config.json"]) {
    put(p.wt, file, file === "trickster.config.json" ? `${fs.readFileSync(path.join(p.main, file))}\n` : "change\n");
    gitIn(p.wt, "add", "-f", file); gitIn(p.wt, "commit", "-qm", "self change");
    const done = p.run("--role", "card"); assert.notEqual(done.status, 0, file); assert.match(say(done), /review.*itself|self|gate code/i);
    gitIn(p.wt, "reset", "--hard", "HEAD~1");
  }
  gitIn(p.wt, "mv", "trickster.config.json", "renamed.json"); gitIn(p.wt, "commit", "-qm", "rename config");
  assert.notEqual(p.run("--role", "card").status, 0); gitIn(p.wt, "reset", "--hard", "HEAD~1");
  gitIn(p.wt, "rm", "trickster.config.json"); gitIn(p.wt, "commit", "-qm", "delete config");
  assert.notEqual(p.run("--role", "card").status, 0);
  assert.equal(p.calls().length, 0); assert.equal(p.facts().length, 0);
});

test("start gates refuse an unbuilt story, wrong branch and picture hold before invoking Codex", { timeout: 120000 }, (t) => {
  const p = fixture(t, { built: false }); const unbuilt = p.run("--role", "card");
  assert.notEqual(unbuilt.status, 0); assert.match(say(unbuilt), /built/i);
  p.store.record({ story: 1, kind: "built", data: { branch: "feature/other", commit: p.head() } });
  const wrong = p.run("--role", "card"); assert.notEqual(wrong.status, 0); assert.match(say(wrong), /branch|built fact/);
  p.store.record({ story: 1, kind: "built", data: { branch: "feature/x", commit: p.head() } });
  put(p.wt, "web/page.html", "picture change"); put(p.wt, "docs/specs/picture.md", "Targets: shots/page.png\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "screen");
  const picture = p.run("--role", "card"); assert.notEqual(picture.status, 0); assert.match(say(picture), /picture/i);
  assert.equal(p.calls().length, 0); assert.equal(p.facts().length, 0);
});

test("no supplied answer or lens is accepted; subagents are blocked by the real fact guard and CLI", { timeout: 120000 }, (t) => {
  const p = fixture(t);
  for (const args of [["--answer", answer()], ["APPROVED"], ["--role", "windows-process"], ["--role", "performance"]]) assert.notEqual(p.run(...args).status, 0);
  for (const command of ["trickster codex review 1", 'node bin/trickster.js codex "re"\'view\' 1']) {
    const guard = spawnSync(process.execPath, [path.join(ROOT, "scripts/hooks/fact-guard.js")], { cwd: p.main, env: p.env, encoding: "utf8", windowsHide: true,
      input: JSON.stringify({ cwd: p.main, agent_id: "builder-1", agent_type: "builder", tool_name: "Bash", tool_input: { command } }), timeout: 60000 });
    assert.equal(guard.status, 2, say(guard)); assert.match(say(guard), /codex review.*main|main.*codex review/i);
  }
  p.env.TRICKSTER_AGENT = "card-reviewer"; assert.notEqual(p.run("--role", "card").status, 0);
  assert.equal(p.facts().length, 0); assert.equal(p.calls().length, 0);
});

test("Codex approvals settle on green and merge output names their provenance", { timeout: 120000 }, (t) => {
  const p = fixture(t); assert.equal(p.run("--role", "card").status, 0); assert.equal(p.facts("approved").length, 0);
  require("../../scripts/ship/status").save({ trust: path.join(p.main, ".git/trickster"), config: p.store.config }, p.head(), p.store.config.lanes);
  require("../../scripts/hooks/review-gate").settle({ root: p.main, store: p.store, now: Date.now() }, 1, p.head(), "check");
  assert.equal(p.facts("approved").length, 1);
  const line = require("../../scripts/ship/merge").codexVerdicts(p.store, { id: 1 }, p.head());
  assert.match(line, /Codex.*card-reviewer/);
});
