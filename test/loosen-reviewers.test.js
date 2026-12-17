"use strict";
// #747 (docs/specs/loosen-reviewers.md): the owner's rules of 07-12; the two buckets are rules/review-buckets.md.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const doc = (...file) => fs.readFileSync(path.join(__dirname, "..", ...file), "utf8").replace(/\s+/g, " ");
const flat = (name) => doc("agents", `${name}.md`);

for (const name of ["card-reviewer", "security-reviewer", "isolation-reviewer"]) {
  test(`${name}: reads the two buckets from rule review-buckets; only lows is APPROVED`, { timeout: 10000 }, () => {
    const text = flat(name);
    assert.match(text, /`trickster rule rule:review-buckets`/);
    assert.match(text, /Only lows: APPROVED/);
    assert.doesNotMatch(text, /No finding: APPROVED/);
  });
}

test("review-buckets: blocking is CHANGES and stays in the PR, for the seven kinds", { timeout: 10000 }, () => {
  const rule = doc("rules", "review-buckets.md");
  assert.match(rule, /## Blocking .{0,100}verdict CHANGES and stays in the PR/);
  assert.match(rule, /the diff adds.{0,80}normal use or a sloppy agent hits.{0,40}security hole.{0,40}false claim.{0,60}test that proves nothing.{0,60}`test-quality` \(high\).{0,60}unmet card bullet.{0,60}screen target.{0,60}`route up`.{0,20}## Low/);
});

test("review-buckets: everything else is a low, for the punch list and never CHANGES", { timeout: 10000 }, () => {
  assert.match(doc("rules", "review-buckets.md"), /## Low Everything else is a low.{0,80}medium.{0,80}`Later:`.{0,200}punch list and never makes the verdict CHANGES/);
});

test("card-reviewer: lows go to one punch-list story per track, done when the track closes", { timeout: 10000 }, () => {
  assert.match(flat("card-reviewer"), /ONE punch-list story per track.{0,200}links it to each merged story.{0,100}done together when the track closes/);
});

test("card-reviewer: a repeated class needs a Design fix at round 2", { timeout: 10000 }, () => {
  assert.match(flat("card-reviewer"), /repeated [^.]*class[^.]*`Design fix:`[^.]*at round 2/);
});

test("spec-reviewer: a risky card's spec carries a threat-model line, written at spec review", { timeout: 10000 }, () => {
  const text = flat("spec-reviewer");
  assert.match(text, /risky card's spec[^.]*`Threat model:` line[^.]*who the gate defends against[^.]*bug classes to test/);
  assert.match(text, /spec wording is a low/i);
});

test("notice.md: step 2 keeps blocking findings in the PR and sends lows to one punch-list story per track", { timeout: 10000 }, () => {
  assert.match(doc("skills", "orchestrate", "notice.md"), /Blocking findings \(rule `review-buckets`\) stay in the PR\. Every low [^.]*ONE punch-list story per track/);
});

test("team playbook: blocking findings are fixed before merging; lows, introduced or not, go to the punch list", { timeout: 10000 }, () => {
  assert.match(doc("docs", "rules", "team-playbook.md"), /Blocking findings \(rule `review-buckets`\) are fixed tests-first before merging; lows, also ones the change introduced, go to the track's one punch-list story/);
});

test("the buckets are defined once: no file keeps its own list or the older bucket words", { timeout: 10000 }, () => {
  const users = [["agents", "card-reviewer.md"], ["agents", "security-reviewer.md"], ["agents", "isolation-reviewer.md"],
    ["skills", "orchestrate", "notice.md"], ["docs", "rules", "team-playbook.md"], ["docs", "specs", "loosen-reviewers.md"]];
  for (const file of users) {
    assert.doesNotMatch(doc(...file), /every other finding|each other finding|other findings go|high finding|low or medium|must-fix and high|test that proves nothing/i, file.join("/"));
  }
});
