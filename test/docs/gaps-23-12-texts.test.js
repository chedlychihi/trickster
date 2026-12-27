// Workflow gaps run 23-12 (#1189): the texts of Spec values 3, 4, 5, 8, 9, 10 and 14 stand in the files that need them.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");

const read = (file) => fs.readFileSync(path.join(ROOT, ...file.split("/")), "utf8").replace(/\r\n/g, "\n");
const flat = (file) => read(file).replace(/\s+/g, " ");

test("texts A: the orchestrate skill names `story move <id> first`", () => {
  assert.match(`${read("skills/orchestrate/SKILL.md")}${read("skills/orchestrate/plan.md")}`, /story move <id> first/);
});

test("texts B: an agent trap sends text that names a command through the Write tool", () => {
  const traps = read("rules/agent-traps.md").split(/\n(?=- )/).filter((one) => !/inline script/.test(one));
  assert.ok(traps.some((one) => /Write tool/.test(one) && /\btext\b/i.test(one) && /\bcommand\b/i.test(one)), "no such trap");
});

test("texts C: the reader's own text tells it to write pass=builder in its fact line", () => {
  assert.match(read("agents/spec-reviewer.md"), /pass=builder/);
});

test("texts E: the cost line, the places line and the playbook line are where findings and corrections are written", (t) => {
  const buckets = flat("rules/review-buckets.md");
  assert.match(buckets, /Cost: <size>, <what it adds>/);
  assert.match(buckets, /question, never a fix/);
  assert.match(flat("agents/builder.md"), /every place that asks the same question[^.]*one function/);
  for (const file of ["skills/orchestrate/SKILL.md", "skills/session-end/SKILL.md"]) {
    assert.match(flat(file), /Playbook: <file> now says/, file);
    assert.doesNotMatch(flat(file), /--signal correction/, `${file} asks for no retro entry`);
  }
  const p = storyProject(t);
  const hint = (prompt) => {
    const done = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "guided-collab.js")], { input: JSON.stringify({ cwd: p.main, hook_event_name: "UserPromptSubmit", prompt, session_id: "s1" }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
    assert.equal(done.status, 0, done.stderr);
    return done.stdout ? JSON.parse(done.stdout).hookSpecificOutput.additionalContext : "";
  };
  const correction = hint("no, that is wrong");
  assert.match(correction, /Playbook: .*now says/);
  assert.doesNotMatch(correction, /retro log/);
  assert.match(hint("I don't understand"), /retro log <id> --signal correction --subject understanding/);
});

test("texts G: the shipper reports after the required run ended, with its result", () => {
  assert.match(flat("agents/pr-shipper.md"), /after the required run (?:has )?ended[^.]*result/i);
});
