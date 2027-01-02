// Who is speaking (#851, docs/features/safety.md): the hooks that take the owner's words from a
// UserPromptSubmit payload act only when nobody but the owner can have sent them: `source` user, sdk or absent (older
// Claude Code). Real hooks, throwaway projects.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chatProject } = require("../helpers/switch-chat");
const { laneProject } = require("../helpers/lane-approval-chat");
const { lookProject } = require("../helpers/look-ok-chat");

// the four machine sources of Claude Code's types, one a later version could add, and a key that holds no source name
const REFUSED = ["system", "loop_wakeup", "schedule_wakeup", "poll_event", "a_new_source", null, "", 42];
const OWNER = [{ source: "user" }, { source: "sdk" }, {}];

const away = (p) => fs.existsSync(path.join(p.trust, "away.json"));

test("auto merge on from a sender that is not the owner sets nothing", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  for (const source of REFUSED) {
    assert.equal(p.say("auto merge on", { source }).status, 0, String(source));
    p.unchanged(String(source));
  }
});

test("auto merge on from the owner sets the switch, whether the source says user, sdk or nothing", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  for (const [at, extra] of OWNER.entries()) {
    p.say(at % 2 ? "auto merge off" : "auto merge on", extra);
    assert.equal(p.setFacts().length, at + 1, JSON.stringify(extra));
  }
});

test("approve lanes from a sender that is not the owner approves nothing", { timeout: 120000 }, (t) => {
  const p = laneProject(t);
  assert.equal(p.show().status, 0);
  for (const source of REFUSED) {
    assert.equal(p.say("approve lanes", { source }).status, 0, String(source));
    assert.equal(p.ok(p.cmd("A")), false, String(source));
  }
});

test("approve lanes from the owner approves the shown lanes, whether the source says user, sdk or nothing", { timeout: 120000 }, (t) => {
  for (const extra of OWNER) {
    const p = laneProject(t);
    assert.equal(p.show().status, 0);
    p.say("approve lanes", extra);
    assert.equal(p.ok(p.cmd("A")), true, JSON.stringify(extra));
  }
});

test("Look OK from a sender that is not the owner records nothing", { timeout: 120000 }, (t) => {
  const p = lookProject(t);
  assert.equal(p.shown().status, 0);
  for (const source of REFUSED) {
    assert.equal(p.say("Look OK", { source }).status, 0, String(source));
    assert.deepEqual(p.facts("look-ok"), [], String(source));
  }
});

test("Look OK from the owner records the fact, whether the source says user, sdk or nothing", { timeout: 120000 }, (t) => {
  for (const extra of OWNER) {
    const p = lookProject(t);
    assert.equal(p.shown().status, 0);
    p.say("Look OK", extra);
    assert.equal(p.facts("look-ok").length, 1, JSON.stringify(extra));
  }
});

test("back from a sender that is not the owner keeps Away", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  p.away();
  for (const source of REFUSED) {
    p.say("back", { source });
    assert.equal(away(p), true, String(source));
  }
});

test("back from the owner ends Away, whether the source says user, sdk or nothing", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  for (const extra of OWNER) {
    p.away();
    p.say("back", extra);
    assert.equal(away(p), false, JSON.stringify(extra));
  }
});
