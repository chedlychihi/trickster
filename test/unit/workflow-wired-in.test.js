// The workflow wired in from setup (#45; docs/specs/workflow-wired-in.md): a fresh session in a set-up repo works the
// trickster way with no brief. The welcome hook adds the workflow contract and the orchestrate session-start check to
// the context; `trickster setup --answers` merges a "## Workflow" block into CLAUDE.md; guided-collab sends a new
// request (a feature or a fix) to feature-build / orchestrate. The real run (a fresh repo, a session given only
// "add X") is the owner's acceptance test, not a test here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, ROOT } = require("../helpers/project");

const welcome = (cwd) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "welcome.js")], {
  cwd, input: "{}", encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd, TRICKSTER_LOAD_FACTOR: "3" },
});
const contextOf = (run) => (run.stdout ? JSON.parse(run.stdout).hookSpecificOutput.additionalContext : "(no context)");
const put = (root, name, text) => { fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); fs.writeFileSync(path.join(root, name), text); };
const owned = (t, extra = {}) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, ...extra }) });

test("welcome: every session, the owner's too, gets the workflow contract in order, and what the main conversation does", (t) => {
  const p = owned(t);
  const run = welcome(p.main);
  assert.equal(run.status, 0, run.stderr);
  const text = contextOf(run);
  const order = [/stor(y|ies)/i, /orchestrate/i, /test-writer/i, /builder/i, /codex/i, /check --light/, /\bship\b/i, /review/i, /\bmerge\b/i];
  let at = -1;
  for (const word of order) {
    const found = text.slice(at + 1).search(word);
    assert.ok(found >= 0, `${word} after the step before it`);
    at += found + 1;
  }
  assert.match(text, /doesn['’]t build|does not build|never build/i, "the main conversation hands out work and reviews");
  assert.doesNotMatch(text, /how we work/i, "the owner does not get the guest lines");
});

test("welcome: the hand-off (the view's Notes) and the orchestrate check's output are in the context; its lock is released", (t) => {
  const p = owned(t);
  const state = path.join(p.main, ".trickster");
  require("../../scripts/story/handoffs").saveSession(state, "Resume the cart work at story 3.");
  const text = contextOf(welcome(p.main));
  assert.match(text, /## Notes \(saved [\s\S]*Resume the cart work at story 3/);
  assert.match(text, /Nothing left out|left out/i, "the batch and left-out lines");
  assert.equal(fs.existsSync(path.join(state, "coordinator.json")), false, "the welcome leaves no coordinator lock");
});

test("welcome: a failing orchestrate check never blocks and leaves the contract intact", (t) => {
  const p = owned(t);
  const lock = path.join(p.main, ".trickster", "coordinator.json");
  put(p.main, ".trickster/coordinator.json", JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  const run = welcome(p.main);
  assert.equal(run.status, 0, "never blocks");
  const text = contextOf(run);
  assert.match(text, /orchestrate/i);
  assert.match(text, /test-writer/i);
  assert.equal(fs.existsSync(lock), true, "another coordinator's lock is not removed");
});

test("welcome: an override of rule workflow replaces the contract text", (t) => {
  const p = owned(t, { extensions: [{ kind: "override", replaces: "rule:workflow", file: "docs/our-workflow.md" }] });
  put(p.main, "docs/our-workflow.md", "# Our flow\nStories go to the crew first, ZEBRA-CONTRACT.\n");
  const text = contextOf(welcome(p.main));
  assert.match(text, /ZEBRA-CONTRACT/);
  assert.doesNotMatch(text, /test-writer/i, "the core text is not used");
});

test("guided-collab: a new request, a feature or a fix, goes to feature-build and orchestrate first; questions and reviews get nothing", () => {
  const { promptContext } = require("../../scripts/hooks/guided-collab");
  for (const prompt of ["add a dark mode toggle to the settings page", "Please fix the login redirect bug", "fix: the cart total is wrong"]) {
    const context = promptContext(prompt);
    assert.match(context, /feature-build/, prompt);
    assert.match(context, /orchestrate/, prompt);
    assert.match(context, /stor(y|ies)/i, prompt);
    assert.match(context, /never (build|code|edit)|doesn['’]t build|does not build/i, prompt);
  }
  for (const prompt of ["what does the cart total do?", "how do I add a feature flag?", "review the login fix", "explain the fix in PR 12", "This is read-only: fix nothing, list the bugs", "continue"]) {
    assert.equal(promptContext(prompt), null, prompt);
  }
  assert.match(promptContext("sync"), /skill sync/);
});

// ---------- setup: the "## Workflow" block in CLAUDE.md

const ANSWERS = { project: { name: "shop", owner: "t", brief: "", clone: "a" }, branches: { base: "main", live: "main" }, lanes: [], extras: { codex: false, need: "" } };
const apply = (p) => { const lines = []; const code = require("../../scripts/install/setup").apply(p.main, ANSWERS, { out: (line) => lines.push(line), err: (line) => lines.push(line) }); return { code, text: lines.join("\n") }; };
const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "(missing)");
const claudeMd = (p) => path.join(p.main, "CLAUDE.md");
const blocks = (text) => text.split(/^## Workflow\s*$/m).length - 1;

test("setup --answers creates CLAUDE.md with one Workflow block that points at the contract", (t) => {
  const p = project(t, { config: null });
  assert.equal(fs.existsSync(claudeMd(p)), false);
  const done = apply(p);
  assert.equal(done.code, 0, done.text);
  const text = read(claudeMd(p));
  assert.equal(blocks(text), 1);
  assert.match(text, /rule:workflow/, "points at the contract");
  assert.match(text, /orchestrate/i);
  assert.match(text, /doesn['’]t build|does not build|never build/i);
  assert.equal(apply(p).code, 0);
  assert.equal(read(claudeMd(p)), text, "a re-run adds nothing");
});

test("setup --answers merges into an existing CLAUDE.md, keeping its text; a Workflow block the owner edited is never changed", (t) => {
  const p = project(t, { config: null });
  const own = "# Shop\n\n## Commands\n- npm test\n";
  put(p.main, "CLAUDE.md", own);
  assert.equal(apply(p).code, 0);
  const merged = read(claudeMd(p));
  assert.ok(merged.startsWith(own), "the owner's text stays first and unchanged");
  assert.equal(blocks(merged), 1);
  const edited = merged.replace(/(## Workflow\s*\n)/, "$1Our own rule: ship on Fridays.\n");
  fs.writeFileSync(claudeMd(p), edited);
  assert.equal(apply(p).code, 0);
  assert.equal(read(claudeMd(p)), edited, "the edited block stays as the owner wrote it");
  const mine = "# Shop\n\n## Workflow\nWe do it our way.\n";
  fs.writeFileSync(claudeMd(p), mine);
  assert.equal(apply(p).code, 0);
  assert.equal(read(claudeMd(p)), mine, "an owner's own Workflow section is left alone");
});

test("setup --answers: an override of rule workflow-block replaces the block's text; invalid answers write no CLAUDE.md", (t) => {
  const p = project(t, { config: minimalConfig({ extensions: [{ kind: "override", replaces: "rule:workflow-block", file: "docs/block.md" }] }) });
  put(p.main, "docs/block.md", "Work the zebra way: see the crew's page.\n");
  assert.equal(apply(p).code, 0);
  const text = read(claudeMd(p));
  assert.match(text, /^## Workflow\s*$/m);
  assert.match(text, /zebra way/);
  assert.doesNotMatch(text, /rule:workflow\b/, "the core text is not used");
  const bare = project(t, { config: null });
  assert.equal(require("../../scripts/install/setup").apply(bare.main, {}, { out() {}, err() {} }), 1);
  assert.equal(fs.existsSync(claudeMd(bare)), false);
});

test("skill setup names the CLAUDE.md Workflow block", () => {
  const skill = fs.readFileSync(path.join(ROOT, "skills", "setup", "SKILL.md"), "utf8");
  assert.match(skill, /CLAUDE\.md/);
  assert.match(skill, /## Workflow/);
});
