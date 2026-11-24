// The facts log (spec "Created / changed": the state folder's facts; `doctor --restore` rebuilds the stories from it):
// every actor records what happened as one line { ts, story, kind, by, data } appended to <state>/facts.jsonl, never
// rewritten. `story` is the story's ref with the clone's letter (a-7: spec Flow 5, facts always carry the prefix).
// sync.js turns the lines into each story's stage, agent and PR. Tests: test/phase3-stories.test.js.
const fs = require("node:fs");
const path = require("node:path");

// The kinds of a story's fact, in the daily loop's order (spec Flow 4); hook-failed has no story
const KINDS = ["added", "agent-started", "agent-resumed", "agent-stopped", "tests-written", "built", "fixes", "approved", "queued", "red", "shipped", "look-asked", "look-ok", "merged", "closed", "hold", "unhold", "forced"];
const STORYLESS = ["hook-failed"];
// The data a kind cannot do without (the test-writer's commit with its failing count: spec round 6); missing: refused
const REQUIRED = { added: ["title"], "tests-written": ["branch", "commit", "failing"], merged: ["pr"], closed: ["pr"], forced: ["fields", "reason"] };
const MAX_LINE = 4000;
const MAX_TEXT = 300;

const factsFileOf = (stateDir) => path.join(stateDir, "facts.jsonl");

/** A fact's line under 4 KB (one append stays one write); long texts in data clipped */
function lineOf(fact) {
  const line = JSON.stringify(fact);
  if (Buffer.byteLength(line) < MAX_LINE) return line;
  // shortcut: a story's details over 300 characters come back clipped from `doctor --restore`; keep them in a side file if that bites
  const data = Object.fromEntries(Object.entries(fact.data || {}).map(([key, value]) => [key, typeof value === "string" ? value.slice(0, MAX_TEXT) : value]));
  const clipped = JSON.stringify({ ...fact, data });
  return Buffer.byteLength(clipped) < MAX_LINE ? clipped : JSON.stringify({ ...fact, data: { clipped: true } });
}

/** The problem of a fact before it is written (its kind, its story, its data), or null */
function problemOf(fact) {
  if (![...KINDS, ...STORYLESS].includes(fact?.kind)) return `unknown fact kind "${fact?.kind}" (one of: ${KINDS.join(", ")})`;
  const lacking = (REQUIRED[fact.kind] || []).filter((key) => [undefined, null, ""].includes(fact.data?.[key]));
  if (lacking.length) return `a ${fact.kind} fact needs data ${REQUIRED[fact.kind].join(", ")} (missing: ${lacking.join(", ")})`;
  return null;
}

/** Appends one fact line (the time stamped here) */
function appendFact(file, fact, now = Date.now()) {
  const line = lineOf({ ts: new Date(now).toISOString(), story: fact.story ?? null, kind: fact.kind, by: String(fact.by || "claude"), data: fact.data || {} });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${line}\n`);
}

/** The facts in append order; a broken or half-written line skipped with a warning → { facts, warnings } */
function readFacts(file) {
  if (!fs.existsSync(file)) return { facts: [], warnings: [] };
  const facts = [];
  const warnings = [];
  fs.readFileSync(file, "utf8").split("\n").forEach((line, at) => {
    if (!line.trim()) return;
    try {
      const fact = JSON.parse(line);
      if (!fact || typeof fact.kind !== "string") throw new Error("no kind");
      facts.push(fact);
    } catch (error) { warnings.push(`${path.basename(file)} line ${at + 1} skipped: ${error.message}`); }
  });
  return { facts, warnings };
}

module.exports = { KINDS, STORYLESS, REQUIRED, factsFileOf, lineOf, problemOf, appendFact, readFacts };
