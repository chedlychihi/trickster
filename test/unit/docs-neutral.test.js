// early: reads product documentation
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

// Same patterns as phase1-neutral.test.js; split words keep this file from naming its own forbidden terms.
const FIRST_PROJECT_WORDS = new RegExp([["g", "n", "g"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["gui", "ld"],
  ["\bb", "ot\b"], ["\bdev", ":up\b"], ["\bw", "ow\b"], ["war", "craft"]].map((parts) => parts.join("")).join("|"), "i");
const PERSONAL_PATH = /[A-Za-z]:[\/]+Users[\/]+(?!x[\/])\w|\/home\/\w|\bDesk[t]op\b/;

function docsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? docsFiles(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
}

test("every file under docs/ has no first-project word and no personal path", () => {
  for (const file of docsFiles(path.join(ROOT, "docs")).filter((one) => !/\.(png|jpe?g|gif)$/i.test(one))) { // a picture is bytes, not text: a word can occur in them by chance (#857, spec-ready-1.png)
    const text = fs.readFileSync(file, "utf8");
    const name = path.relative(ROOT, file);
    assert.doesNotMatch(text, FIRST_PROJECT_WORDS, name);
    assert.doesNotMatch(text, PERSONAL_PATH, name);
  }
});

test("words are found: each first-project word and a personal Windows path", { timeout: 120000 }, () => {
  const words = [["g", "n", "g"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["gui", "ld"], ["b", "ot"], ["dev", ":up"], ["w", "ow"], ["war", "craft"]].map((parts) => parts.join(""));
  const paths = [["C:", "Users", "alice", "app"].join("\\")];

  const missed = [...words.filter((word) => !FIRST_PROJECT_WORDS.test(`a ${word} line`)), ...paths.filter((one) => !PERSONAL_PATH.test(`see ${one}`))];

  assert.deepEqual(missed, []);
});

// ---------- the light path (#76, docs/specs/light-path.md, Test plan "Docs" and Spec values "Agent texts")

const BUILDING_TEXTS = ["agents/builder.md", "agents/test-writer.md", "agents/card-reviewer.md", "skills/orchestrate/job-card.md", "skills/feature-build/SKILL.md"];
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n?/g, "\n");
/** The text's sentences: wrapped lines joined, a list item or a heading starts its own */
const sentences = (text) => text.replace(/\n(?!\s*(?:\d+\.|[-*#|]|\n))\s*/g, " ").split(/\n+|(?<=[.:;])\s+(?=[A-Z`])/);

test("light path: no building text tells an agent to run npm test or the full trickster check; the suite runs once at ship", () => {
  for (const file of BUILDING_TEXTS) {
    for (const sentence of sentences(read(file))) {
      const at = sentence.search(/npm test|`trickster check(?! --light| --no-post| --all --no-post)/); // the builder runs its own `check --light` since #438; the card's own check since #863
      if (at >= 0) assert.match(sentence.slice(0, at), /\bnever\b/i, `${file}: ${sentence}`);
    }
  }
  for (const file of ["agents/builder.md", "agents/card-reviewer.md", "skills/orchestrate/job-card.md"]) {
    assert.match(read(file), /never[^.\n]*(?:full|whole) suite|never[^.\n]*npm test/i, `${file} says the full suite is never run while building`);
  }
});

// ---------- the work router (#300 Part 1, docs/specs/work-router-parts.md "Texts"; #286: no hardcoded line count)

const textFiles = (dir) => docsFiles(path.join(ROOT, dir)).filter((file) => file.endsWith(".md")).map((file) => path.relative(ROOT, file).replace(/\\/g, "/"));
const AGENT_TEXTS = () => ["agents", "skills", "rules"].flatMap(textFiles);

test("tiny route: the agent, skill and rule texts the spec cites name the tiny route", () => {
  for (const file of ["agents/builder.md", "agents/test-writer.md", "agents/card-reviewer.md", "rules/feature-spec.md", "skills/orchestrate/modes.md", "skills/orchestrate/notice.md", "skills/orchestrate/job-card.md", "skills/feature-build/SKILL.md"]) {
    assert.match(read(file), /tiny route|tiny-route/i, file);
  }
  assert.match(read("agents/builder.md"), /fact: tests-written/, "the builder records tests-written on a tiny-route card");
  assert.match(read("skills/orchestrate/notice.md"), /prGate\.router\.tinyMaxLines/, "small changes take the tiny route at card save");
  assert.match(read("agents/card-reviewer.md"), /Route: tiny \(at most <n> lines\)/, "the reviewer reads its limit from the brief line");
  assert.match(read("agents/card-reviewer.md"), /route up: normal: <m> lines/);
});

test("#286: no agent, skill or rule text hardcodes the tiny limit (\"50 changed lines\", \"over 50\", \"20 lines\")", () => {
  for (const file of AGENT_TEXTS()) assert.doesNotMatch(read(file), /50 changed lines|over 50\b|\b20 (?:changed )?lines/i, file);
  assert.doesNotMatch(read("agents/card-reviewer.md"), /\b50 lines/, "the description's light-path size goes too");
});

// ---------- story #64: "extend before you add" and "update shared tests", the four test limits (owner, 27-11)

const TEST_LIMITS = [
  "A new test goes in the existing test file of the module it tests; a new file only when none covers it, and the report says so.",
  "A new step of a flow extends that flow's journey, never a parallel journey.",
  "A spec change to a value shared tests, fixtures or helpers assert rewrites them in the tests-first commit, never a second test beside the old one.",
  "Reuse `test/helpers`; a new helper only when none fits, never a near copy.",
];
const flat = (file) => read(file).replace(/\s+/g, " ");

test("test limits: skill reuse-first holds the four limits word for word and the test-writer points to them", () => {
  const skill = flat("skills/reuse-first/SKILL.md");
  for (const limit of TEST_LIMITS) assert.ok(skill.includes(limit), `skills/reuse-first/SKILL.md lacks: ${limit}`);
  const writer = flat("agents/test-writer.md");
  assert.match(writer, /four (?:test )?limits[^.]*`reuse-first`/i, "agents/test-writer.md points to the four limits in skill reuse-first");
  assert.ok(!writer.includes(TEST_LIMITS[2]), "limit 3 has one home, skill reuse-first (story #227)");
});

// ---------- the security-reviewer (#310, docs/specs/work-router-parts.md "Security-reviewer")

const frontMatter = (file) => Object.fromEntries((read(file).match(/^---\n([\s\S]*?)\n---/) || [, ""])[1].split("\n").map((line) => line.split(/:\s*(.*)/).slice(0, 2)));

test("security-reviewer: read-only like the card-reviewer, model opus at effort medium", () => {
  const agent = frontMatter("agents/security-reviewer.md");
  assert.equal(agent.name, "security-reviewer");
  assert.equal(agent.tools, frontMatter("agents/card-reviewer.md").tools, "tools as the card-reviewer");
  assert.equal(agent.model, "opus");
  assert.equal(agent.effort, "medium"); // #1101: medium at most
});

test("security-reviewer: reads the traps and the input, and names the five check groups", () => {
  const text = flat("agents/security-reviewer.md");
  assert.match(text, /rule:agent-traps/);
  assert.match(text, /trickster story card show/);
  assert.match(text, /trickster story handoff show/);
  for (const group of [/\bhooks\b/i, /process starts/i, /allow lists/i, /\bsecrets\b/i, /\bpaths\b/i]) assert.match(text, group, String(group));
  assert.match(text, /file:line/);
});

test("security-reviewer: a finding that weakens a safety gate is must-fix", () => {
  assert.match(flat("agents/security-reviewer.md"), /weakens a safety gate[^.]*must-fix/i);
});

test("security-reviewer: report shape points to agent-reports, the verdict command, no processes left", () => {
  const text = flat("agents/security-reviewer.md");
  assert.match(text, /rule `agent-reports`/);
  assert.match(text, /trickster verdict <APPROVED\|CHANGES> --as security-reviewer --sha <full 40-character head sha/);
  assert.match(text, /Processes left: none/);
});

test("security-reviewer: names no project path and no Ruling step", () => {
  const text = read("agents/security-reviewer.md");
  assert.doesNotMatch(text, FIRST_PROJECT_WORDS);
  assert.doesNotMatch(text, PERSONAL_PATH);
  assert.doesNotMatch(text, /Ruling:/);
});

test("risky route: the orchestrate chain names the security-reviewer", () => {
  assert.match(flat("skills/orchestrate/notice.md"), /risky chain:[^.]*security-reviewer/i);
});
