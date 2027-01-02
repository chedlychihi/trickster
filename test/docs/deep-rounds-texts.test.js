// #1492 part A (docs/specs/planning-gets-simpler.md, journey deep-rounds): deep question rounds before a spec. The rule holds
// them in one place, no text limits them or writes a spec ahead of its turn. Read-only tests of this checkout.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const SR = require("../helpers/spec-ready");
const { promptContext } = require("../../scripts/hooks/guided-collab");
const { sessionContext } = require("../../scripts/hooks/welcome");

const raw = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const read = (file) => raw(file).replace(/\s+/g, " ");
const has = (text, patterns) => assert.deepEqual(patterns.filter((one) => !one.test(text)).map(String), [], "missing from the text");
const RULE = "rules/feature-spec.md";

/** Every committed text that tells trickster or the user how a spec is made */
function texts() {
  const listed = spawnSync("git", ["ls-files", "--", "rules", "skills", "agents", "scripts", "docs/features", "CLAUDE.md", "docs/rules/team-playbook.md", "docs/rules/owner-playbook.md"],
    { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(listed.status, 0, listed.stderr);
  const files = listed.stdout.split("\n").filter((file) => file && fs.existsSync(path.join(ROOT, file)));
  assert.ok(files.includes(RULE), "the files were listed");
  return files;
}
const ordered = (patterns) => texts().flatMap((file) => { const text = read(file); return patterns.filter((one) => one.test(text)).map((one) => `${file}: ${one}`); });

test("#1492 A: feature-spec holds the rounds: no limit, the four topics, and when they end", { timeout: 120000 }, () => {
  has(read(RULE), [/no limit on (the )?(number of )?(questions|rounds)/i, /goal and better concept/i, /design choices/i, /daily use and screens/i,
    /edge cases and failures/i, /last answers/i, /no open decision/i, /nothing to add/i]);
});

// "round" in another sense (a fix round, a look, related stories on one branch) is not matched
test("#1492 A: no text orders a separate scope or assess step, limits the questions of a spec, or says there is no other round", { timeout: 120000 }, () => {
  assert.deepEqual(ordered([/scope round/i, /scope answers/i, /assess question/i, /should this story be assessed/i, /short rounds/i,
    /full for a feature/i, /quality-of-life round/i, /\bplay(s|ed)?[- ](it )?back\b/i, /no other round/i, /1-3 questions/i,
    /at most 4 questions\) shows/i, /\b(its|the) one round\b/i, /\bone question round\b/i, /\bthen one round \(one question-tool call/i, /spec Q&A: one round/i, /answers each in the spec's `## Critique`/i, /only something new joins/i]), []);
});

test("#1492 A: the rule, feature-build, the notice step and the spec-reviewer name the order rounds, draft, critic, yes", { timeout: 120000 }, () => {
  const without = [RULE, "skills/feature-build/SKILL.md", "skills/orchestrate/notice.md", "agents/spec-reviewer.md"]
    .filter((file) => !/rounds, draft, critic,? (and )?(one |the |your )?yes/i.test(read(file)));
  assert.deepEqual(without, []);
});

test("#1492 A: a critic's finding that changes what the user gets is a round before the yes", { timeout: 120000 }, () => {
  assert.match(read(RULE), /finding that changes what the user gets[^.]{0,120}round[^.]{0,80}before the yes/i);
});

test("#1492 A: a spec-writer start by day without the recorded round is refused, as today", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Tags é", "--kind", "feature");
  const started = SR.start(p, "spec-writer");
  assert.ok(started.blocked && started.text.includes("no first round"), `${started.status}: ${started.text}`);
});

test("#1492 A: \"Chosen for you\" stands only beside unattended, for what the critic opens after finished rounds", { timeout: 120000 }, () => {
  assert.match(read(RULE), /finished rounds[^.]{0,120}critic[^.]{0,120}recommended answer/i);
  const lines = texts().flatMap((file) => raw(file).split("\n").filter((line) => line.includes("Chosen for you")).map((line) => `${file}: ${line.trim()}`));
  assert.ok(lines.length, "the line has its name somewhere");
  assert.deepEqual(lines.filter((line) => !/unattended/i.test(line)), []);
});

test("#1492 A: the rule says a spec is written at the story's turn or in the preparation, never ahead", { timeout: 120000 }, () => {
  has(read(RULE), [/turn comes[^#]{0,200}preparation/i, /no spec is written ahead/i]);
});

test("#1492 A: no text writes specs ahead or goes on with the next ready stories", { timeout: 120000 }, () => {
  assert.deepEqual(ordered([/next ready stories/i, /specced beside/i, /write the specs (it names|of)/i, /70% of the stretch/i,
    /prepares the next story/i, /meanwhile gets only round, spec/i, /with specced work left/i]), []);
  assert.match(read("docs/rules/owner-playbook.md"), /with stories left on the line/i, "what a Night plan is offered for");
});

test("#1492 A: the rule says who decides what and what \"enough\" does", { timeout: 120000 }, () => {
  has(read(RULE), [/alone only technical details/i, /sees, gets or pays[^.]{0,40}asked/i, /"enough"/i,
    /shown once[^.]{0,80}recommended answers/i, /one yes makes them the user's answers, or the story is saved/i]);
});

test("#1492 A: a big or risky story of a group gets rounds of its own", { timeout: 120000 }, () => {
  assert.match(read(RULE), /big or risky story[^.]{0,80}rounds of its own/i);
});

test("#1492 A: the prompt hook and the welcome line say rounds", { timeout: 120000 }, () => {
  const said = {
    feature: promptContext("can you add a dark mode toggle") || "",
    idea: promptContext("what if we add tags?") || "",
    welcome: sessionContext({ names: ["sam"], owner: "alex" }).additionalContext,
  };
  assert.deepEqual(Object.keys(said).filter((key) => !/\brounds\b/i.test(said[key])), []);
  assert.match(said.idea, /spec now or save/i);
});

test("#1492 A: preparation: a needs line of a critic's round takes the recommended answer, one from before the draft stays", { timeout: 120000 }, () => {
  const step = /\n4\. [\s\S]*?(?=\n5\. )/.exec(raw("skills/orchestrate/preparation.md").replace(/\r/g, ""))?.[0].replace(/\s+/g, " ") || "";
  has(step, [/`needs` line of a critic's round[^.]*recommended answer[^.]*cleared[^.]*recap/i, /from before the draft stays[^.]*waits/i]);
});
