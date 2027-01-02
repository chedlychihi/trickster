// #1492 part B (docs/specs/planning-gets-simpler.md, journey planning): the planning line, beside next-start.test.js (its
// size limit). The story CLI and the real hooks, in throwaway projects.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world, CARD } = require("../helpers/facts-kept");

const T = { timeout: 120000 };
const started = (p, id) => { const done = p.start("builder", CARD(id)); assert.equal(done.status, 0, done.stderr); };
const DUE = "Planning is due: trickster next planning";
const both = (p) => [p.ok("orchestrate", "--no-status"), p.ok("line")];
const planningLine = (p, n) => {
  const line = `Line nearly reached: ${n} can still start. ${DUE}`;
  for (const text of both(p)) assert.ok(text.includes(line), `"${line}":\n${text}`);
};
const noLine = (p) => { for (const text of both(p)) assert.doesNotMatch(text, /Planning is due|nearly reached/); };

test("#1492 B: four stories that can start bring no planning line; a held one makes it three, and it comes", T, (t) => {
  const p = world(t, { n: 5 });
  p.ok("line", "after", "4");
  noLine(p);
  p.ok("hold", "1", "the owner said wait é", "--ask");
  planningLine(p, 3);
});

test("#1492 B: a story that waits for another is not counted", T, (t) => {
  const p = world(t, { n: 5 });
  p.ok("set", "4", "--after", "5");
  p.ok("line", "after", "4");
  planningLine(p, 3);
});

test("#1492 B: with nothing left to start while work runs, the planning line says zero", T, (t) => {
  const p = world(t, { n: 2 });
  p.ok("line", "after", "1");
  started(p, 1);
  planningLine(p, 0);
});

test("#1492 B: three stories without an agreed spec count as startable", T, (t) => {
  const p = world(t, { n: 4, kind: "feature" });
  p.ok("line", "after", "3");
  planningLine(p, 3);
});

test("#1492 B: three unstarted stories with every place taken count as startable", T, (t) => {
  const p = world(t, { n: 5 });
  const file = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), stories: { caps: { inFlight: 1 } } }));
  p.ok("line", "after", "4");
  started(p, 1);
  planningLine(p, 3);
});

test("#1492 B: Line reached says planning is due only while an idea or a story below the line exists", T, (t) => {
  const p = world(t, { n: 2 });
  p.ok("line", "after", "2");
  noLine(p);
  for (const id of ["1", "2"]) p.ok("end", id, "answered", "--why", "built é");
  for (const text of both(p)) {
    assert.match(text, /Line reached/);
    assert.doesNotMatch(text, /Planning is due/);
  }
  p.ok("idea", "A wish é");
  for (const text of both(p)) assert.match(text, /Line reached[^\n]*Planning is due: trickster next planning/);
});

// kept from the dropped track-todo journey (#1192): no workflow gap is forgotten when the line is reached
test("Line reached names an open gap before the stories, not one put into a story", T, (t) => {
  const p = world(t, { n: 2 });
  p.ok("line", "after", "1");
  p.ok("idea", "Gap slow gate é", "--gap"); // #3
  p.ok("idea", "Gap lost note é", "--gap"); // #4
  p.ok("put", "3", "into", "2");
  p.ok("end", "1", "answered", "--why", "built é");
  const text = p.ok("line");
  assert.match(text, /Line reached[^\n]*Open workflow gaps:[^\n]*Gap lost note é/);
  assert.doesNotMatch(text, /Gap slow gate é/);
});
