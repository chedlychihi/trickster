// Retro intake (#395, docs/specs/retro-intake-tests.md test 22): the counts line of docs/parity.md equals the rows
// counted, per section (core rows = rows whose Story cell does not start with project-only or dropped; done = the first
// word of "Trickster today"), and the retro intake row is there, owned by #395. Pure file reading, no process.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const TEXT = fs.readFileSync(path.join(__dirname, "..", "docs", "parity.md"), "utf8");

/** { done, core } of the table rows under one `## ` section */
function count(section) {
  const body = TEXT.split(/^## /m).find((part) => part.startsWith(section) && /^\r?\n/.test(part.slice(section.length))) || "";
  const rows = body.split(/\r?\n/).filter((line) => line.startsWith("| ") && !line.startsWith("| Feature |"))
    .map((line) => line.replace(/\\\|/g, "\u0001").split("|").slice(1, -1).map((cell) => cell.trim()));
  const core = rows.filter((cells) => !/^(project-only|dropped)/i.test(cells[3]));
  return { done: core.filter((cells) => /^done\b/i.test(cells[2])).length, core: core.length };
}

test("the counts line equals the rows counted: core rows done of core rows, Dashboard and Workflow", () => {
  const line = /\*\*Core rows done: (\d+) of (\d+)\*\* \([^;]*; Dashboard (\d+) of (\d+), Workflow (\d+) of (\d+)\)/.exec(TEXT);
  assert.ok(line, "the counts line is there");
  const [dashboard, workflow] = [count("Dashboard"), count("Workflow")];
  assert.deepEqual(line.slice(1).map(Number), [dashboard.done + workflow.done, dashboard.core + workflow.core, dashboard.done, dashboard.core, workflow.done, workflow.core]);
});

test("the retro intake row names #395 and, once built, its files", () => {
  const row = TEXT.split(/\r?\n/).find((one) => one.startsWith("| Retro intake: problems recorded as they happen"));
  assert.ok(row, "the row is under Skills");
  assert.match(row, /\| #395 \|/);
  assert.match(row, /\| done scripts\/story\/retro-log\.js/, "built: the row is done with the new writer's file");
});
