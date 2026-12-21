// `story reopen` and `story spec-ready` are logged like `undo|restore` (docs/specs/parts-as-stories.md, story #993): a subagent's line
// refuses the call, the main conversation's line stays allowed while an agent line is in the same window.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { storyText, matches, logCall, callerAgent } = require("../../scripts/story/call-log");

for (const args of [["reopen", "5", "why"], ["spec-ready", "5", "--agreed"]]) {
  test(`call log captures and matches story ${args[0]}`, () => {
    const text = storyText(`node bin/trickster.js story ${args.join(" ")}`);
    assert.ok(text);
    assert.equal(matches(text, args), true);
    assert.equal(matches(text, ["undo", "5"]), false);
  });
  test(`story ${args[0]}: an agent's own line refuses, the main conversation's own line is allowed beside an agent's other call`, (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reopen caller é "));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
    const now = Date.now();
    logCall(dir, { agent: "other", cmd: "story fact 9 built", now: now - 5000 });
    logCall(dir, { agent: "builder", cmd: `story ${args.join(" ")}`, now: now - 4000 }); // more than the 1 s twin gap (#1142) from the main line below
    assert.equal(callerAgent(dir, now, args), "builder");
    logCall(dir, { agent: null, cmd: `story ${args.join(" ")}`, now: now - 1000 });
    assert.equal(callerAgent(dir, now, args), null);
  });
  test(`story ${args[0]}: an agent's line within a second of the main line refuses both (#1142)`, (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "reopen twin é "));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
    const now = Date.now();
    logCall(dir, { agent: "builder", cmd: `story ${args.join(" ")}`, now: now - 2000 });
    logCall(dir, { agent: null, cmd: `story ${args.join(" ")}`, now: now - 1000 });
    assert.equal(callerAgent(dir, now, args), "builder");
  });
}
