// Shared by test/ship/opens-green.test.js and test/story/big-story-parts.test.js: a built, not yet shipped story over the
// next-step world with the fake gh that knows drafts.
const assert = require("node:assert/strict");
const path = require("node:path");
const { world, read, put } = require("./next-step");
const { ROOT } = require("./project");

// each fake is named whole: a path built from a variable makes the helper scan reach every helper (#710)
const FAKES = { "fake-gh-draft.js": path.join(ROOT, "test/helpers/fake-gh-draft.js"), "fake-gh-vars.js": path.join(ROOT, "test/helpers/fake-gh-vars.js") };

/** story #1 of session s1, built on feature/x at its head, not shipped yet */
function built(t, extra, fake = "fake-gh-draft.js") {
  const p = world(t, { extra });
  p.env.TRICKSTER_GH = FAKES[fake];
  p.work("two"); p.idle();
  p.fact(1, "built", { branch: "feature/x", commit: p.head() });
  p.ship = () => { const done = p.run("ship", [...p.args, "--story", "1"]); assert.equal(done.status, 0, p.say(done)); return p.say(done); };
  p.pr = () => read(p.file)[0];
  p.checks = (bucket) => put(p.dir, "github.json.checks", JSON.stringify({ 1: [p.check(bucket)] }));
  p.readies = () => p.calls().filter((args) => args[0] === "pr" && args[1] === "ready").length;
  p.watched = async () => (await p.watching().done).output;
  return p;
}

module.exports = { built };
