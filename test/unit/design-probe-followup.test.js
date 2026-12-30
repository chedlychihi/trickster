// #675 design probe: no idea gets an end date (#1191). #1490: `idea --probe` and the `probe-missing` retro signal are
// gone. Story CLI in a temp project (spaces, non-ASCII letters).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify } = require("../helpers/simplify");

const T = { timeout: 120000 };
const DAY = 86400000;
const PAST = "2026-01-01T00:00:00.000Z";
const isIdea = (one) => one.inbox === true || one.stage === "inbox";
const TEXT = "follow-up of #2: rename the badge é";

/** story #1 (the seed) and #2; with `line`, both are above a line */
function setup(t, { line = false } = {}) {
  const p = simplify(t);
  Object.assign(p.env, { HOME: p.dir, GIT_CONFIG_GLOBAL: path.join(p.dir, "global gitconfig") });
  fs.writeFileSync(p.env.GIT_CONFIG_GLOBAL, "");
  p.ok("add", "Planned story é", "--done-when", "it works");
  if (line) p.ok("line", "after", "2");
  return p;
}

test("no date ends an idea: a from idea with a passed end date stays in the Inbox", T, (t) => {
  const p = setup(t);
  p.ok("idea", "A plain finding ü", "--why", "Why and what", "--from", "2");
  const plain = p.id("A plain finding ü");
  const old = new Date(Date.now() - 30 * DAY).toISOString();
  p.patch(plain, { addedAt: old, touchedAt: old, updatedAt: old, expiresAt: PAST });
  p.ok("status", "--no-file");
  assert.equal(isIdea(p.item(plain)), true, "no idea gets an end date applied");
});

test("#1490: idea --probe is gone: no probe flag is stored", T, (t) => {
  const p = setup(t);
  p.run("story", "idea", TEXT, "--why", "Why and what", "--from", "2", "--probe");
  assert.deepEqual(JSON.parse(fs.readFileSync(p.listFile, "utf8")).items.filter((one) => one.probe !== undefined), []);
});

test("#1490: retro log refuses probe-missing: the report line is gone", T, (t) => {
  const p = setup(t);
  const done = p.run("retro", "log", "1", "--signal", "probe-missing", "--subject", "card-reviewer", "--evidence", "no probe line");
  assert.notEqual(done.status, 0, done.stdout);
});
