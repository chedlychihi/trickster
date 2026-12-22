// Shared by the #1178 speedometer tests (docs/specs/speedometer.md): a temp project with seeded stories, a facts log made
// by the test (never a copy of a real one) and a reader of the one line. The spec fixes the words of the quality part and
// shows the time part by example (`2 h 36 min: 57 min work, ...`); causes are matched by the names of value 2's table.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { simplify, story } = require("./simplify");
const { openStore } = require("../../scripts/story/store");
const { refOf } = require("../../scripts/story/clone");
const W = require("./workflow-map");

const MIN = 60000;
const QUALITY = /^\s*(Right the first time|Needed \d+ fix rounds?|Fix round \d+|Not reviewed)/;
const CAUSE = { work: /^work\b/i, rework: /^rework\b/i, unknown: /unknown/i, checks: /checks and merge/i, off: /session/i, another: /another story/i,
  place: /free place|a place/i, answer: /your answer/i, fix: /fix.*not.*start|not.*start.*fix/i, review: /review.*not.*start|not.*start.*review/i,
  nothing: /nothing was running/i, other: /^other\b/i };

/** A project over `items`; p.log(events, raw) replaces the facts log: [minutes ago, story, kind, data, extra], raw lines */
function world(t, items, config = {}) {
  const p = simplify(t, config);
  p.seed(items);
  p.view({});
  p.factsFile = path.join(p.state, "facts.jsonl");
  p.clone = openStore(p.main).clone();
  p.log = (events, raw = []) => {
    const now = Date.now();
    const lines = [...events].sort((a, b) => b[0] - a[0]).map(([ago, id, kind, data = {}, extra = {}]) => JSON.stringify({
      ts: new Date(now - ago * MIN).toISOString(), story: typeof id === "string" ? id : refOf(id, p.clone), kind, by: "hook", via: "hook", data, ...extra }));
    fs.writeFileSync(p.factsFile, `${[...lines, ...raw].join("\n")}\n`);
  };
  return p;
}

const iso = (ago) => new Date(Date.now() - ago * MIN).toISOString();
/** a story merged `ago` minutes ago */
const mergedStory = (id, ago = 300, more = {}) => story(id, { doneAt: iso(ago), resolution: { kind: "done", merged: true, by: "merge", at: iso(ago) }, link: { pr: 100 + id, branch: `feature/s${id}` }, ...more });

// facts of one agent's span and of a review, as events relative to `base` minutes ago
const span = (base, id, role, from, to, agentId = `${role}-${id}-${from}`) => [[base - from, id, "agent-started", { role }], [base - to, id, "agent-stopped", { role, agentId }]];
const verdict = (base, id, at, said, sha, more = {}, role = "code-reviewer") => [base - at, id, "verdict", { role, verdict: said, sha: sha.repeat(40), ...more }];
const fact = (base, id, at, kind, data = {}) => [base - at, id, kind, data];
const shipped = (base, id, ship, merge) => [fact(base, id, ship, "shipped"), fact(base, id, merge, "merged", { pr: 100 + id })];

const DURATION = "\\d+ h(?: \\d+ min)?|\\d+ min";
/** "1 h 28 min" | "57 min" | "2 h" in minutes */
const minutesOf = (text) => Number(/(\d+) h/.exec(text)?.[1] || 0) * 60 + Number(/(\d+) min/.exec(text)?.[1] || 0);

/** The one speedometer line of an output; fails when there is none or more than one */
function lineOf(out, what = "output") {
  const found = out.split(/\r?\n/).filter((line) => QUALITY.test(line));
  assert.equal(found.length, 1, `${what}: one line starting with the quality words:\n${out}`);
  return found[0].trim();
}

/** { total, parts: [{ minutes, words }], of(cause) } of a line with a time */
function breakdown(line) {
  const first = new RegExp(DURATION).exec(line);
  assert.ok(first, `a time in: ${line}`);
  const rest = line.slice(line.indexOf(":", first.index) + 1).replace(/,?\s*reopened after the merge|,?\s*so far/g, "");
  const parts = [...rest.matchAll(new RegExp(`(${DURATION}) ([^,;]+)`, "g"))].map((one) => ({ minutes: minutesOf(one[1]), words: one[2].trim().replace(/\.$/, "") }));
  const of = (cause) => parts.filter((one) => CAUSE[cause].test(one.words)).reduce((sum, one) => sum + one.minutes, 0);
  return { total: minutesOf(first[0]), parts, of };
}

/** The lines the all-stories `next` prints under one story's head: the hint, when there is one */
function under(out, id) {
  const lines = out.split(/\r?\n/);
  const at = lines.findIndex((line) => line.startsWith(`#${id} (`));
  assert.ok(at >= 0, `#${id} is listed:\n${out}`);
  const end = lines.findIndex((line, i) => i > at && !/^\s/.test(line));
  return lines.slice(at + 1, end < 0 ? undefined : end).filter((line) => line.trim()).map((line) => line.trim());
}

module.exports = { W, MIN, CAUSE, world, story, mergedStory, iso, span, verdict, fact, shipped, lineOf, breakdown, under };
