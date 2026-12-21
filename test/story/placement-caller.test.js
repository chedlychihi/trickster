// #1005: filing uses the shell call's caller, including a main call immediately after an agent's.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify } = require("../helpers/simplify");
const { storyText, matches, logCall } = require("../../scripts/story/call-log");

for (const args of [["idea", "A hook finding", "--why", "Why and what", "--track", "alpha"], ["add", "A hook story", "--track", "alpha"], ["main", "add", "A hook main"]]) {
  test(`filing call log captures the whole title: ${args[0]}`, { timeout: 120000 }, () => {
    const text = storyText(`node bin/trickster.js story ${args.join(" ")}`);
    assert.ok(text);
    assert.equal(matches(text, args), true);
    assert.equal(matches(text, args.map((word) => word === "alpha" ? "beta" : word === "A hook main" ? "Other main" : word)), false);
  });
}

test("the owner's filing after an agent call can choose a track; an agent's --track never places even a map match there", { timeout: 120000 }, (t) => {
  const p = simplify(t, { tracks: { alpha: { words: ["hook"] } } });
  const planFile = path.join(p.state, "plan.json");
  fs.writeFileSync(planFile, JSON.stringify({ version: 1, tracks: [{ id: "alpha", name: "Alpha", direction: "Hooks", stories: [], retiredAt: null }], needs: [] }));
  const agent = ["idea", "A hook finding", "--why", "Why and what", "--from", "1", "--track", "alpha"];
  logCall(p.state, { agent: "test-writer", cmd: storyText(`trickster story ${agent.join(" ")}`) });
  p.refuses(agent, /--track/);
  const owner = ["idea", "The owner's unrelated finding", "--why", "Why and what", "--track", "alpha"];
  logCall(p.state, { agent: null, cmd: storyText(`trickster story ${owner.join(" ")}`) });
  p.ok(...owner);
  const filed = p.list().items.find((one) => one.title === owner[1]);
  assert.ok(JSON.parse(fs.readFileSync(planFile, "utf8")).tracks[0].stories.includes(filed.id));
});
