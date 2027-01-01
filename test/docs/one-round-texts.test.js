// #1492 part A (docs/specs/planning-gets-simpler.md, journey one-round): a spec gets one question round. The rule holds
// it once, no other text orders an old round, the order is round, draft, critic, yes. Read-only tests of this checkout.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const SR = require("../helpers/spec-ready");
const { promptContext } = require("../../scripts/hooks/guided-collab");

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\s+/g, " ");
const has = (text, patterns) => assert.deepEqual(patterns.filter((one) => !one.test(text)).map(String), [], "missing from the text");

test("#1492 A: feature-spec holds the round: one question-tool call with the smallest version, the recommended design and what stays out", { timeout: 120000 }, () => {
  has(read("rules/feature-spec.md"), [/one round/i, /one question-tool call/i, /at most 4 questions/i, /smallest version/i, /dropping the story/i,
    /recommended design/i, /gets?\b[^.]{0,60}loses?\b[^.]{0,60}pays?\b/i, /really different/i, /stays out/i, /Chosen for you/,
    /critic[^.]{0,80}in full/i, /only for something new/i]);
});

test("#1492 A: feature-spec says who gets no round, how an idea and a group get theirs, and what happens unattended", { timeout: 120000 }, () => {
  has(read("rules/feature-spec.md"), [/one way only: .{1,40}say no to discuss/i, /spec now or save/i, /one round for the group/i, /on each story/i,
    /assess\w*\b[^.]{0,80}references[^.]{0,120}pay off|references[^.]{0,80}assess\w*\b[^.]{0,120}pay off/i,
    /unanswered[^.]{0,40}waits|nobody answered[^.]{0,40}waits/i, /recommended answers[^.]{0,120}return report/i]);
});

const ORDERS = [/scope round/i, /scope answers/i, /assess question/i, /should this story be assessed/i, /short rounds/i,
  /full for a feature/i, /quality-of-life round/i, /\bplay(s|ed)?[- ](it )?back\b/i];

test("#1492 A: no rule, skill, agent, hook or map text orders a scope, assess or later round", { timeout: 120000 }, () => {
  const listed = spawnSync("git", ["ls-files", "--", "rules", "skills", "agents", "scripts/hooks", "scripts/story/workflow-map-steps.js", "CLAUDE.md", "docs/rules/team-playbook.md"],
    { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(listed.status, 0, listed.stderr);
  const files = listed.stdout.split("\n").filter((file) => file && fs.existsSync(path.join(ROOT, file)));
  assert.ok(files.includes("rules/feature-spec.md"), "the files were listed");
  const found = files.flatMap((file) => { const text = read(file); return ORDERS.filter((one) => one.test(text)).map((one) => `${file}: ${one}`); });
  assert.deepEqual(found, []);
});

test("#1492 A: a feature request and an idea bring the one round from the prompt hook", { timeout: 120000 }, () => {
  assert.match(promptContext("can you add a dark mode toggle") || "", /one round/i);
  has(promptContext("what if we add tags?") || "", [/spec now or save/i, /one round/i]);
});

test("#1492 A: the rule, feature-build, the notice step and the spec-reviewer name the order round, draft, critic, yes", { timeout: 120000 }, () => {
  const without = ["rules/feature-spec.md", "skills/feature-build/SKILL.md", "skills/orchestrate/notice.md", "agents/spec-reviewer.md"]
    .filter((file) => !/round, draft, critic,? (and )?(one |the |your )?yes/i.test(read(file)));
  assert.deepEqual(without, []);
});

test("#1492 A: a spec-writer start by day without the recorded round is refused, as today", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Tags é", "--kind", "feature");
  const started = SR.start(p, "spec-writer");
  assert.ok(started.blocked && started.text.includes("no first round"), `${started.status}: ${started.text}`);
});
