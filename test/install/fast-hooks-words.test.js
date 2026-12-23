// Journey fast-hooks-throw step 4, the owner's words (#825, docs/specs/fast-hooks.md, value 6): each is recorded before
// a hanging guided-collab starts, and its line arrives. A file of its own: each case waits for a deadline.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { entry, fire, said, fakeHook, withCopy } = require("../helpers/fast-hooks");
const { chatProject } = require("../helpers/switch-chat");
const { laneProject } = require("../helpers/lane-approval-chat");
const { lookProject } = require("../helpers/look-ok-chat");

/** The copy's guided-collab hangs after noting whether `done()` already held */
function hanging(p, done) {
  const mark = path.join(p.dir, "seen-by-guided");
  p.done = () => done();
  withCopy(p, { change: (copy) => fs.writeFileSync(path.join(copy, "scripts", "hooks", "guided-collab.js"),
    fakeHook(`  require("node:fs").writeFileSync(${JSON.stringify(mark)}, "started");\n  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000);`)) });
  return mark;
}

function say(p, prompt, mark) {
  const { names } = entry("UserPromptSubmit");
  assert.deepEqual(names, ["look-ok-chat", "lane-ok-chat", "switch-chat", "guided-collab"]);
  const run = fire(p.main, names, { hook_event_name: "UserPromptSubmit", prompt }, { env: { ...p.env, TRICKSTER_HOOK_TIMEOUT_MS: "8000" } });
  assert.equal(run.status, 0, run.stderr);
  assert.ok(fs.existsSync(mark), "guided-collab was started");
  return said(run).context;
}

test("auto merge on is saved and answered though guided-collab hangs", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  const mark = hanging(p, () => p.saved());
  const context = say(p, "auto merge on", mark);
  assert.ok(p.done(), "the switch is saved");
  assert.match(context, /auto ?merge/i);
});

test("approve lanes records the shown lanes and answers though guided-collab hangs", { timeout: 120000 }, (t) => {
  const p = laneProject(t);
  const mark = hanging(p, () => p.ok(p.cmd("A")));
  assert.equal(p.show().status, 0);
  const context = say(p, "approve lanes", mark);
  assert.ok(p.done(), "the lane is approved");
  assert.match(context, /Approved 2 lane commands/);
});

test("Look OK is recorded and answered though guided-collab hangs", { timeout: 120000 }, (t) => {
  const p = lookProject(t);
  const mark = hanging(p, () => p.facts("look-ok").length === 1);
  assert.equal(p.shown().status, 0);
  const context = say(p, "Look OK", mark);
  assert.ok(p.done(), "the fact is recorded");
  assert.match(context, /Look OK recorded for #1/);
});
