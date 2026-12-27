// First-pass yield starts with answered GitHub rows carrying partsOpen (#1282), one first answer per branch.
const path = require("node:path");
const { read } = require("../lib/runs");

function measure(rows) {
  const first = new Map();
  for (const row of rows) {
    if (row.kind !== "check" || row.on !== "github" || row.partsOpen !== false || row.dirty || !row.branch
      || !["green", "red"].includes(row.answer) || row.status !== row.answer) continue;
    if (!first.has(row.branch)) first.set(row.branch, row);
  }
  const last = [...first.values()].slice(-20), of = last.length;
  const right = last.filter((row) => row.answer === "green").length;
  const percent = of ? Math.round(right / of * 100) : 0;
  return { last, right, of, percent, line: of < 5 ? "" : `Right at the first full check: ${right} of the last ${of} stories (${percent} %)` };
}

const line = (store) => measure(read(path.join(store.dir, "runs.jsonl"))).line;

/** One weekly finding, with the three most frequent failing tests in that same window, files when logged. */
function finding(rows) {
  const result = measure(rows);
  if (!result.line || result.right / result.of >= 0.6) return null;
  const counts = new Map();
  for (const row of result.last.filter((one) => one.answer === "red")) {
    const seen = new Set();
    for (const red of row.red || []) for (const test of red.tests?.length ? red.tests : [red.test]) {
      if (!test) continue;
      const key = `${red.file || ""}\0${test}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const one = counts.get(key) || { test, ...(red.file ? { file: red.file } : {}), count: 0 };
      one.count += 1; counts.set(key, one);
    }
  }
  return { rate: result.line, tests: [...counts.values()].sort((a, b) => b.count - a.count || a.test.localeCompare(b.test)).slice(0, 3) };
}

module.exports = { measure, line, finding };
