"use strict";
// #747 (docs/specs/loosen-reviewers.md): the owner's rules of 07-12; the two buckets are rules/review-buckets.md.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const doc = (...file) => fs.readFileSync(path.join(__dirname, "..", "..", ...file), "utf8").replace(/\s+/g, " ");
const flat = (name) => doc("agents", `${name}.md`);

for (const name of ["card-reviewer", "security-reviewer"]) {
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

test("review-buckets: a small find is a risk or met in natural use; the story's own files, another file, or not reported", { timeout: 10000 }, () => {
  const text = doc("rules", "review-buckets.md");
  assert.match(text, /Neither a risk nor met in natural use \| not reported, not filed/);
  assert.match(text, /in files this story changes \| fixed in this story, before the approval/);
  assert.match(text, /in other files \| one line under Ideas/);
  assert.match(text, /one such batch at most\. After it only a risk, or a fault the fix itself made, asks for changes again/);
  assert.match(text, /story low/);
  assert.doesNotMatch(text, /punch list|Everything else is a low/i);
});

test("card-reviewer: passes each low and marks a risk, and names no punch list", { timeout: 10000 }, () => {
  assert.match(flat("card-reviewer"), /--low[\s\S]*--risk/);
  assert.doesNotMatch(flat("card-reviewer"), /punch.list/i);
});

test("card-reviewer: a repeated class needs a Design fix at round 2", { timeout: 10000 }, () => {
  assert.match(flat("card-reviewer"), /repeated [^.]*class[^.]*`Design fix:`[^.]*at round 2/);
});

test("spec-reviewer: a risky card's spec carries a threat-model line, written at spec review", { timeout: 10000 }, () => {
  const text = flat("spec-reviewer");
  assert.match(text, /risky card's spec[^.]*`Threat model:` line[^.]*who the gate defends against[^.]*bug classes to test/);
  assert.match(text, /spec wording is a low/i);
});

test("notice.md: step 2 keeps blocking findings in the PR and has each low answered", { timeout: 10000 }, () => {
  const text = doc("skills", "orchestrate", "notice.md");
  assert.match(text, /Blocking findings \(rule `review-buckets`\) stay in the PR\./);
  assert.match(text, /story low/);
  assert.doesNotMatch(text, /punch.list/i);
});

test("team playbook: blocking findings are fixed before merging; every low is answered before it too", { timeout: 10000 }, () => {
  const text = doc("docs", "rules", "team-playbook.md");
  assert.match(text, /Blocking findings \(rule `review-buckets`\) are fixed tests-first before merging/);
  assert.match(text, /story low/);
  assert.doesNotMatch(text, /punch-list story/);
});

test("the buckets are defined once: no file keeps its own list or the older bucket words", { timeout: 10000 }, () => {
  const users = [["agents", "card-reviewer.md"], ["agents", "security-reviewer.md"],
    ["skills", "orchestrate", "notice.md"], ["docs", "rules", "team-playbook.md"], ["docs", "specs", "loosen-reviewers.md"]];
  for (const file of users) {
    assert.doesNotMatch(doc(...file), /every other finding|each other finding|other findings go|high finding|low or medium|must-fix and high|test that proves nothing/i, file.join("/"));
  }
});
