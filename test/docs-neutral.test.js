const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

// Same patterns as phase1-neutral.test.js; split words keep this file from naming its own forbidden terms.
const FIRST_PROJECT_WORDS = new RegExp([["g", "n", "g"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["gui", "ld"],
  ["\bb", "ot\b"], ["\bdev", ":up\b"], ["\bw", "ow\b"], ["war", "craft"]].map((parts) => parts.join("")).join("|"), "i");
const PERSONAL_PATH = /[A-Za-z]:[\/]+Users[\/]+(?!x[\/])\w|\/home\/\w|\bDesk[t]op\b/;

function docsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? docsFiles(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
}

test("every file under docs/ has no first-project word and no personal path", () => {
  for (const file of docsFiles(path.join(ROOT, "docs"))) {
    // a picture's bytes are no text (#342's target shots under docs/pictures); phase1-neutral skips them the same way
    const bytes = fs.readFileSync(file);
    if (/\.(png|jpe?g|gif|webp)$/i.test(file) || bytes.subarray(0, 8000).includes(0)) continue;
    const text = bytes.toString("utf8");
    const name = path.relative(ROOT, file);
    assert.doesNotMatch(text, FIRST_PROJECT_WORDS, name);
    assert.doesNotMatch(text, PERSONAL_PATH, name);
  }
});

// ---------- the light path (#76, docs/specs/light-path.md, Test plan "Docs" and Spec values "Agent texts")

const BUILDING_TEXTS = ["agents/builder.md", "agents/test-writer.md", "agents/card-reviewer.md", "skills/orchestrate/job-card.md", "skills/feature-build/SKILL.md"];
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n?/g, "\n");
/** The text's sentences: wrapped lines joined, a list item or a heading starts its own */
const sentences = (text) => text.replace(/\n(?!\s*(?:\d+\.|[-*#|]|\n))\s*/g, " ").split(/\n+|(?<=[.:;])\s+(?=[A-Z`])/);

test("light path: no building text tells an agent to run npm test or the full trickster check; the suite runs once at ship", () => {
  for (const file of BUILDING_TEXTS) {
    for (const sentence of sentences(read(file))) {
      const at = sentence.search(/npm test|`trickster check/);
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
  assert.match(read("agents/builder.md"), /--by builder/, "the builder records tests-written on a tiny-route card");
  assert.match(read("skills/orchestrate/notice.md"), /prGate\.router\.tinyMaxLines/, "small changes take the tiny route at card save");
  assert.match(read("agents/card-reviewer.md"), /Route: tiny \(at most <n> lines\)/, "the reviewer reads its limit from the brief line");
  assert.match(read("agents/card-reviewer.md"), /route up: normal: <m> lines/);
});

test("tiny route: no agent, skill or rule text names the light path", () => {
  for (const file of AGENT_TEXTS()) assert.doesNotMatch(read(file), /light[- ]path|light card|--path light|prGate\.lightPath/i, file);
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
