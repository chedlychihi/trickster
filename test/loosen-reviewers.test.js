"use strict";
// #747 (docs/specs/loosen-reviewers.md): each reviewer file states the owner's four rules of 07-12.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const flat = (name) => fs.readFileSync(path.join(__dirname, "..", "agents", `${name}.md`), "utf8").replace(/\s+/g, " ");
const T = { timeout: 10000 };

for (const name of ["card-reviewer", "security-reviewer", "isolation-reviewer"]) {
  test(`${name}: CHANGES only for a must-fix the diff adds; adversarial constructions and spec wording are lows`, T, () => {
    const text = flat(name);
    assert.match(text, /CHANGES only for [^.]*the diff adds[^.]*normal use or a sloppy agent hits[^.]*security hole[^.]*false claim[^.]*test that proves nothing/);
    assert.match(text, /Adversarial constructions and spec wording are lows/);
    assert.match(text, /Only lows: APPROVED/);
    assert.doesNotMatch(text, /No finding: APPROVED/);
  });
}

test("card-reviewer: lows go to one punch-list story per track, done when the track closes", T, () => {
  assert.match(flat("card-reviewer"), /ONE punch-list story per track.{0,200}links it to each merged story.{0,100}done together when the track closes/);
});

test("card-reviewer: a repeated class needs a Design fix at round 2", T, () => {
  assert.match(flat("card-reviewer"), /repeated [^.]*class[^.]*`Design fix:`[^.]*at round 2/);
});

test("spec-reviewer: a risky card's spec carries a threat-model line, written at spec review", T, () => {
  const text = flat("spec-reviewer");
  assert.match(text, /risky card's spec[^.]*`Threat model:` line[^.]*who the gate defends against[^.]*bug classes to test/);
  assert.match(text, /spec wording is a low/i);
});

const doc = (...file) => fs.readFileSync(path.join(__dirname, "..", ...file), "utf8").replace(/\s+/g, " ");

test("notice.md: step 2 keeps must-fix and high findings in the PR and sends only lows to one punch-list story per track", T, () => {
  const notice = doc("skills", "orchestrate", "notice.md");
  assert.match(notice, /Must-fix and high findings stay in the PR\. Every low and `Later:` line is [^.]*ONE punch-list story per track/);
});

test("card-reviewer: an unmet bullet, a target difference and route up stay blocking", T, () => {
  assert.match(flat("card-reviewer"), /Also CHANGES, never lows: an unmet card bullet, a difference from a screen target and the tiny route's `route up`/);
});

test("team playbook: lows, introduced by the change or not, go to the punch list", T, () => {
  const playbook = doc("docs", "rules", "team-playbook.md");
  assert.doesNotMatch(playbook, /any finding the change itself introduced, are fixed/);
  assert.match(playbook, /lows, also ones the change introduced, go to the track's one punch-list story/);
});
