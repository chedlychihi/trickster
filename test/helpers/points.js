// Shared with test/story/lessons-close.test.js: made-up stories with dated lines written into a throwaway project's list.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { story } = require("./simplify");

const DAY = 86400000;
/** `days` ago and a minute more, so "27 days" stays 27 */
const ago = (days) => new Date(Date.now() - days * DAY - 60000).toISOString();
const step = (id, text, days = 27, more = {}) => ({ id, type: "task", text, serves: 1, done: false, at: ago(days), addedAt: ago(days), ...more });
/** A docs story (no spec gate) added `days` ago, its lines the given texts (or steps) */
const aged = (id, lines = [], days = 27, more = {}) => {
  const steps = lines.map((one, at) => (typeof one === "string" ? step(at + 1, one, days) : one));
  return story(id, { kind: "docs", addedAt: ago(days), updatedAt: ago(days), touchedAt: ago(days), steps, nextStep: steps.length + 1, ...more });
};

/** The list of `p` (a facts-kept world or a retro intake) replaced by `items`, with p.items / p.item / p.pointsFile */
function seed(p, items) {
  p.pointsFile = path.join(p.state, "stories.json");
  if (!fs.existsSync(p.pointsFile)) p.ok("add", "Seed é");
  const old = JSON.parse(fs.readFileSync(p.pointsFile, "utf8"));
  fs.writeFileSync(p.pointsFile, JSON.stringify({ ...old, next: Math.max(0, ...items.map((one) => one.id)) + 1, items }, null, 2));
  p.items = () => JSON.parse(fs.readFileSync(p.pointsFile, "utf8")).items;
  p.item = (id) => p.items().find((one) => one.id === id);
  p.stepOf = (id, n) => p.item(id).steps.find((one) => one.id === n);
  return p;
}

/** A refusal of the feature itself: a failure saying `pattern`, never today's "unknown command" */
function refusedSaying(done, pattern) {
  assert.notEqual(done.status, 0, done.stdout);
  assert.doesNotMatch(done.stderr, /unknown command/i, "not built");
  assert.match(done.stderr, pattern);
}

module.exports = { ago, step, aged, seed, refusedSaying };
