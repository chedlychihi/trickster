// #1208, the reviews of a9b27083: how the old-test table and entries are read, and which parts a ship judges.
const test = require("node:test");
const assert = require("node:assert/strict");
const { scene, refused } = require("../helpers/ready-check");
const { sectionOf } = require("../helpers/probe-spec");

const PROBE = `${sectionOf().split("\n").slice(1).join("\n")}\nLoop: none: nothing here stays open`;
const touches = (gone) => ["- `src/cart.js`", "", `**Gone or changed**: ${gone}`].join("\n");
const Old = require("../../scripts/checks/old-tests");
const specOf = (entry) => `## Touches\n**Gone or changed**: ${entry}\n\n## Parts\n`;

test("C: a bare path in a table row counts, a bullet list is split by line, and a <…> word is not searched", () => {
  const rows = Old.rowsOf("| Test file | Do | What, or into which test | Part |\n|---|---|---|---|\n| test/story/old-tests.test.js | keep | still true | A |\n");
  assert.deepEqual(rows.map((row) => row.file), ["test/story/old-tests.test.js"]);
  assert.deepEqual(Old.entriesOf(specOf("\n- gone `story sweep` (A)\n- changed `/api/plan` (B)")).map((one) => [one.kind, one.thing, one.parts]),
    [["gone", "story sweep", ["A"]], ["changed", "/api/plan", ["B"]]]);
  assert.equal(Old.matcher("story end <id>").test('p.ok("end", "4")'), true);
});

test("C: ready check: a segment without gone or changed, or without a backticked name, is named", { timeout: 300000 }, (t) => {
  const p = scene(t);
  for (const [entry, segment] of [["removed `story sweep` (A)", /removed/], ["gone `story sweep` (A); changed a spec over 3 build items (C)", /a spec over 3 build items/]]) {
    p.spec({ parts: { Touches: touches(entry), "Design probe": PROBE } });
    refused(p, /Gone or changed/, segment);
  }
});

test("D: a part's ship judges its own part; the whole story's, or its last open part's, judges all", () => {
  const step = (part, done) => ({ type: "task", text: `Part ${part}: x`, done });
  assert.equal(Old.shipParts({ steps: [step("A", false), step("B", false)] }, "A"), "A");
  assert.equal(Old.shipParts({ steps: [step("A", true), step("B", false)] }, "B"), "");
  assert.equal(Old.shipParts({ steps: [step("A", false), step("B", false)] }, "A,B"), "");
  assert.equal(Old.shipParts({ steps: [step("A", false), step("B", false)] }, ""), "");
  const dropped = { ...step("B", false), resolution: { kind: "dropped" } };
  assert.equal(Old.shipParts({ steps: [step("A", false), dropped] }, "A"), "", "a dropped step is not open");
  assert.equal(Old.shipParts({ steps: [step("A", true), step("B", true)] }, "Z"), "Z", "an unknown letter is kept, to be refused");
});

test("B: the ship skill and the pr-shipper say a part's ship takes --part", () => {
  for (const file of ["skills/ship-a-branch/SKILL.md", "agents/pr-shipper.md"]) {
    assert.match(require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "..", file), "utf8"), /--part <letter/, file);
  }
});
