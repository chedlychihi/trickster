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
    const text = fs.readFileSync(file, "utf8");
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

test("light path: the agent, skill and rule texts the spec cites name the light path", () => {
  for (const file of ["agents/builder.md", "agents/test-writer.md", "agents/card-reviewer.md", "rules/feature-spec.md", "skills/orchestrate/modes.md", "skills/orchestrate/notice.md"]) {
    assert.match(read(file), /light[- ]path|light card/i, file);
  }
  assert.match(read("agents/builder.md"), /--by builder/, "the builder records tests-written on a light card");
  assert.match(read("skills/orchestrate/notice.md"), /--path light/, "the Small fixes line picks the path at card time");
});
