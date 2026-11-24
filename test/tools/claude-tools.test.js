// npm run tools (scripts/claude-tools.js): the project's Claude Code plugins and the suggested programs on this PC, the
// missing ones with their install command. Nothing is installed by it.
const test = require("node:test");
const assert = require("node:assert/strict");
const { report } = require("../../scripts/claude-tools");

const markets = { caveman: { source: { source: "github", repo: "JuliusBrussee/caveman" } } };
const all = { rtk: true, uv: true, graphify: true };

test("a missing plugin says how to add its marketplace and install it; an installed one is ticked", () => {
  const lines = report({ enabled: ["ponytail@ponytail", "caveman@caveman"], installed: ["ponytail@ponytail"], markets, programs: all });
  assert.ok(lines.includes("✅ plugin ponytail@ponytail"));
  assert.ok(lines.includes("❌ plugin caveman@caveman: in Claude Code /plugin marketplace add JuliusBrussee/caveman, then /plugin install caveman@caveman"));
});

test("missing programs name their install command", () => {
  const none = report({ programs: {} }, { missingOnly: true });
  assert.ok(none.some((line) => line.startsWith("❌ rtk") && line.includes("winget install rtk-ai.rtk")));
  assert.ok(none.some((line) => line.startsWith("❌ graphify") && line.includes("uv tool install graphifyy")));
});

test("--missing says nothing when everything is installed", () => {
  assert.deepEqual(report({ enabled: ["ponytail@ponytail"], installed: ["ponytail@ponytail"], programs: all }, { missingOnly: true }), []);
});
