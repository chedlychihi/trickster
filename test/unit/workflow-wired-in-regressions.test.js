// Regressions for the #15 review lows: guided-collab routing of prompts that start with Read/Do/Show/Find or "can you",
// and a welcome that survives an unreadable workflow contract file.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, ROOT } = require("../helpers/project");
const { promptContext } = require("../../scripts/hooks/guided-collab");

const BRIEF = [
  "Read this first: the cart rework.", "", "# Cart rework", "", "## Steps",
  "1. Add a quantity field to the cart line.", "2. Recompute the total on change.", "3. Show the new total in the header.",
  "4. Cover it with tests.", "", "Background: " + "the cart is slow and the totals drift. ".repeat(30),
].join("\n");

test("guided-collab: a brief or build request that starts with Read, Do, Show or Find still gets the feature-build context", () => {
  assert.ok(BRIEF.length >= 1200);
  assert.match(promptContext(BRIEF), /spec now or save/, "#1492 A: a long brief is discussed first (#1104)");
  assert.doesNotMatch(promptContext(BRIEF), /play it back/i);
  for (const prompt of ["Do build a new feature for the cart", "Show me a new feature for the cart: build it", "Find the cause and fix the login bug, build a feature flag too"]) {
    const context = promptContext(prompt);
    assert.match(context || "", /feature-build/, prompt.slice(0, 40));
  }
});

test("guided-collab: polite requests ('can you', 'could you') to add or fix get feature-build and orchestrate; a refusal gets nothing", () => {
  for (const prompt of ["can you add a dark mode toggle", "could you fix the login bug"]) {
    const context = promptContext(prompt) || "";
    assert.match(context, /feature-build/, prompt);
    assert.match(context, /orchestrate/, prompt);
  }
  assert.equal(promptContext("I don't want a feature here, just explain X"), null);
});

const welcome = (cwd) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "welcome.js")], {
  cwd, input: "{}", encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
});

test("welcome: an unreadable workflow contract file exits 0 and keeps the playbook and override lines", (t) => {
  const p = project(t, { config: minimalConfig({
    project: { name: "x", owner: "t" },
    playbook: { team: "docs/playbook.md" },
    extensions: [{ kind: "override", replaces: "rule:workflow", file: "docs/our-workflow.md" }],
  }) });
  fs.mkdirSync(path.join(p.main, "docs", "our-workflow.md"), { recursive: true }); // exists at load, cannot be read as a file
  fs.writeFileSync(path.join(p.main, "docs", "playbook.md"), "# Playbook\n");
  const run = welcome(p.main);
  assert.equal(run.status, 0, run.stderr);
  const context = run.stdout ? JSON.parse(run.stdout).hookSpecificOutput.additionalContext : "(no context)";
  assert.match(context, /docs\/playbook\.md/, "the playbook line is kept");
  assert.match(context, /Override: rule workflow: use docs\/our-workflow\.md/, "the override line is kept");
});
