// The plugin lives in the main checkout (spec Flow 1): the Claude desktop app starts a worktree session with
// --project-config-root <main checkout>, so `doctor --setup` fails when the main checkout's .claude/settings.json lacks
// trickster@trickster, naming the fix. The approvals.json deny rule is Edit(...) only: Claude Code never matches a
// Write(...) rule, and `trickster update` removes the one an earlier setup wrote (a REPAIRS step's settings).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, saveCopy, ROOT, DEV_CHANNEL, minimalConfig } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");

const OLD = "Write(**/trickster/approvals.json)";
const FIX = "claude plugin install trickster@trickster --scope project";
const writeSettings = (dir, value) => {
  fs.mkdirSync(path.join(dir, ".claude"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".claude", "settings.json"), JSON.stringify(value));
};
const pluginLine = (root) => require("../../scripts/checks/setup").setupChecks(root).find((one) => /trickster@trickster/.test(one.text));

test("doctor --setup from a worktree fails when the main checkout's settings lack the plugin, naming the fix", (t) => {
  const p = project(t);
  saveCopy(p.main);
  writeSettings(p.wt, { enabledPlugins: { "trickster@trickster": true } }); // the worktree's own install is not what the app loads
  writeSettings(p.main, { enabledPlugins: {}, extraKnownMarketplaces: {} });
  const missing = pluginLine(p.wt);
  assert.equal(missing?.level, "fail", JSON.stringify(missing));
  assert.ok(missing.text.includes(FIX), missing.text);
  assert.match(missing.text, /main checkout/);
  fs.rmSync(path.join(p.main, ".claude"), { recursive: true, force: true });
  assert.equal(pluginLine(p.wt)?.level, "fail", "no settings file at all");
  writeSettings(p.main, { enabledPlugins: { "trickster@trickster": true } });
  assert.equal(pluginLine(p.wt)?.level, "ok");
  assert.equal(pluginLine(p.main)?.level, "ok");
});

test("setup's deny rules hold Edit(**/trickster/approvals.json), never a Write(...) rule", () => {
  const { DENY } = require("../../scripts/install/plugin-settings");
  assert.ok(DENY.includes("Edit(**/trickster/approvals.json)"));
  assert.ok(!DENY.some((rule) => rule.startsWith("Write(")), DENY.join(", "));
});

test("the REPAIRS settings step drops the old Write rule only; a second run changes nothing", () => {
  const { REPAIRS } = require("../../scripts/lib/migrations");
  const steps = REPAIRS.filter((step) => step.settings);
  assert.ok(steps.length, "a REPAIRS step repairs settings");
  const run = (raw) => steps.reduce((next, step) => step.settings(next), structuredClone(raw));
  const raw = { permissions: { allow: ["Read"], deny: ["Bash(curl:*)", OLD, "Edit(**/trickster/approvals.json)"] }, label: "café" };
  const fixed = run(raw);
  // #749: the same pass also gives an install with permissions the switch rules (a spec miss: this test listed the exact result)
  const { SWITCH_ASK, SWITCH_DENY } = require("../../scripts/lib/switch-rules");
  assert.deepEqual(fixed, { ...raw, permissions: { allow: ["Read"], deny: ["Bash(curl:*)", "Edit(**/trickster/approvals.json)", ...SWITCH_DENY], ask: SWITCH_ASK } });
  assert.deepEqual(run(fixed), fixed);
  assert.deepEqual(run({ label: "x" }), { label: "x" }, "settings without permissions kept as they are");
});

test("trickster update removes the old Write rule from .claude/settings.json and keeps the Edit rule", (t) => {
  const p = project(t, { config: minimalConfig(DEV_CHANNEL) });
  const src = sourceRepo(t);
  writeSettings(p.wt, { permissions: { deny: ["Bash(curl:*)", OLD] } });
  const lines = [];
  const code = require(path.join(ROOT, "scripts/install/update")).main(["--source", src.dir], { cwd: p.wt, out: (line) => lines.push(line), err: (line) => lines.push(line) });
  assert.equal(code, 0, lines.join("\n"));
  const deny = JSON.parse(fs.readFileSync(path.join(p.wt, ".claude", "settings.json"), "utf8")).permissions.deny;
  assert.ok(!deny.includes(OLD), deny.join(", "));
  assert.ok(deny.includes("Edit(**/trickster/approvals.json)"));
  assert.ok(deny.includes("Bash(curl:*)"));
});

test("/trickster:update says to install and update the plugin from the main checkout", () => {
  const skill = fs.readFileSync(path.join(ROOT, "skills", "update", "SKILL.md"), "utf8");
  assert.match(skill, /main checkout/);
  assert.ok(skill.includes(FIX), "names the install command");
  assert.match(skill, /--project-config-root/);
});
