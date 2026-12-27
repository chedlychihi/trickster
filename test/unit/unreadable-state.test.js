// #839 (docs/specs/exit-code-and-swallows.md, Test plan 2): an unreadable state file is refused with a cause record, never read
// as empty; a missing one is still empty. Journeys through the story CLI of a throwaway project (spaces, non-ASCII).
// Choices of this test (the spec leaves them open): the refusal is a non-zero exit; stderr's last line starts `cause:`;
// the record lands in <trust>/causes; the corrupt file stays byte for byte in place (no `.corrupt-` aside).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { trustDir } = require("../../scripts/lib/main-checkout");

const T = { timeout: 180000 };
const BAD = "{ not json \u00e9";
const records = (p) => { const dir = path.join(trustDir(p.main), "causes"); return fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".json")) : []; };
const lastLine = (text) => String(text).trimEnd().split(/\r?\n/).pop();
const asides = (p) => fs.readdirSync(p.state).filter((name) => name.includes(".corrupt-"));

/** the refusal: non-zero, a closing cause line, one record, the file untouched, no aside */
function assertRefused(p, run, file) {
  assert.notEqual(run.status, 0, `${run.stdout}${run.stderr}`);
  assert.match(lastLine(run.stderr), /^cause: /, run.stderr);
  assert.equal(records(p).length, 1, run.stderr);
  assert.equal(fs.readFileSync(path.join(p.state, file), "utf8"), BAD);
  assert.deepEqual(asides(p), []);
}

test("story list refuses a stories.json that does not parse, with a cause, and leaves the file", T, (t) => {
  const p = storyProject(t);
  p.ok("add", "first story");
  fs.writeFileSync(path.join(p.state, "stories.json"), BAD);
  assertRefused(p, p.run("list"), "stories.json");
});

test("story add refuses a stories.json that does not parse and writes no new list", T, (t) => {
  const p = storyProject(t);
  p.ok("add", "first story");
  fs.writeFileSync(path.join(p.state, "stories.json"), BAD);
  assertRefused(p, p.run("add", "second story"), "stories.json");
});

test("story list still reads a missing stories.json as an empty list", T, (t) => {
  const p = storyProject(t);
  const run = p.run("list");
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(records(p), []);
});

test("story track list refuses a plan.json that does not parse, with a cause, and leaves the file", T, (t) => {
  const p = storyProject(t);
  p.ok("add", "first story");
  // plan.json is only read beside a list of format 3 (#1191): a newer list ignores a left-over one
  const listFile = path.join(p.state, "stories.json");
  fs.writeFileSync(listFile, JSON.stringify({ ...JSON.parse(fs.readFileSync(listFile, "utf8")), version: 3 }));
  fs.writeFileSync(path.join(p.state, "plan.json"), BAD);
  assertRefused(p, p.run("track", "list"), "plan.json");
});
