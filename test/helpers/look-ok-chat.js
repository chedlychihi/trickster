// Shared by the Look OK in chat tests (#962, docs/specs/look-ok-in-chat.md): a shipping project whose story #1 has a PR that
// touches a screen file, the real hook run as Claude Code runs it (one UserPromptSubmit event on stdin), `story look-shown`
// as the main conversation runs it, and the story's facts read back. The hook script and the command are the feature:
// while they are missing every call fails here with its own words (never a missing import in a test).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./project");
const { shipping, openPr } = require("./ship");
const { openStore } = require("../../scripts/story/store");
const { addStory } = require("../../scripts/story/stories");
const { readFacts } = require("../../scripts/story/facts");

const HOOK = path.join(ROOT, "scripts", "hooks", "look-ok-chat.js");

/** Story #1 (other: no tests-first with code, #973; branch feature/x) with an open PR #1 that touches web/page.html, ui.lookStep on (`ui` overrides) */
function lookProject(t, ui = {}, before, { template, config } = {}) { // template: a templateSet, the file's fixture built once (#711); config: more config keys
  const p = shipping(t, { ...config, ...(template ? { template } : {}), ui: { lookStep: true, files: ["web/**"], uxReviewer: false, ...ui } }); // #1181: the design gate has its own tests
  delete p.env.TRICKSTER_AGENT;
  p.store = openStore(p.wt);
  p.store.change((list) => addStory(list, { title: "A change", kind: "other", branch: "feature/x" }));
  before?.(p); // commits of the branch before the screen change
  p.commit("web/page.html", "<p>new</p>\n"); openPr(p);
  p.head = () => JSON.parse(fs.readFileSync(p.file, "utf8"))[0].headRefOid;
  /** a fix: a new commit, pushed, the PR head moves */
  p.fix = (file = "web/page.css") => { p.commit(file, `a { color: red; } /* ${Date.now()} */\n`); openPr(p); };
  /** the story's pictures as the check stores them (oldest first); `labels` as look-shown lists them, newest first */
  p.pictures = (labels, id = 1) => p.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => (item.id === id ? { ...item, pictures: [...labels].reverse().map((label) => ({ label, path: `${label}.png`, by: "claude", at: new Date().toISOString() })) } : item)) } }));
  /** `trickster story look-shown <id>` as the main conversation (no agent) runs it */
  p.shown = (id = 1, env = {}) => p.run("story", ["look-shown", String(id)], { env: { ...p.env, ...env } });
  p.say = (prompt, extra = {}, opts = {}) => hook(p, prompt, extra, opts);
  p.facts = (kind) => readFacts(p.store.factsFile).facts.filter((fact) => !kind || fact.kind === kind);
  return p;
}

/** The hook run once: { status, stdout, stderr, context } (context: its additionalContext line, "" when it said nothing) */
function hook(p, prompt, extra = {}, { dir = p.main, input } = {}) {
  assert.ok(fs.existsSync(HOOK), "hook missing: scripts/hooks/look-ok-chat.js");
  const event = { hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: dir, ...(prompt === undefined ? {} : { prompt }), ...extra };
  const done = spawnSync(process.execPath, [HOOK], {
    cwd: dir, input: input ?? JSON.stringify(event), encoding: "utf8", windowsHide: true, timeout: 120000,
    env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: dir, TRICKSTER_LOAD_FACTOR: "3" },
  });
  let context = "";
  if (done.stdout?.trim()) context = JSON.parse(done.stdout).hookSpecificOutput?.additionalContext || "";
  return { status: done.status, stdout: done.stdout, stderr: done.stderr, context };
}

module.exports = { lookProject, hook, HOOK };
