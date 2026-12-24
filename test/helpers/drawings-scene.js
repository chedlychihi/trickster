// The ship fixture of drawings-shared and drawings-send (story #1252): story #1 on feature/x with a bare origin.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { gitIn } = require("./project");
const { shipping } = require("./ship");
const { specText } = require("./spec-ready");
const { openStore } = require("../../scripts/story/store");
const { addStory } = require("../../scripts/story/stories");
const { draw, run, ok, save, shelf } = require("./drawings");

const HEAD_LINE = "Not included: a dashboard view";

/** Story #1 on feature/x of a ship fixture with its bare origin; p.spec(name, id, pieces) commits docs/specs/<name>.md */
function scene(t, template, config = {}) {
  const p = shipping(t, { template, prGate: { testsFirst: [] }, ...config });
  openStore(p.wt).change((list) => addStory(list, { title: "Menu é", kind: "chore", branch: "feature/x" }));
  fs.writeFileSync(p.body, "## Changes\nAdded the requested behavior.\n\n## How it was tested\nRan the tests.\n");
  const main = gitIn(p.main, "rev-parse", "main").trim().slice(0, 9);
  p.text = (id, pieces = [], { owner = null, note = "" } = {}) => specText(id, { at: main, owner })
    .replace(HEAD_LINE, [HEAD_LINE, ...(pieces.length ? [`Targets: ${pieces.join(", ")} (owner confirmed)`] : []), ...(note ? [note] : [])].join("\n"));
  p.spec = (name, id, pieces, options) => p.commit(`docs/specs/${name}.md`, p.text(id, pieces, options), `spec ${name}`);
  p.keep = (root, spec, files, env = p.env) => {
    for (const [name, data] of files) draw(root, name, data);
    return save(root, spec, files.map(([name]) => name), env);
  };
  p.shipped = () => { const done = p.run("ship", p.args); assert.equal(done.status, 0, `${done.stdout}${done.stderr}`); return `${done.stdout}${done.stderr}`; };
  /** a story command in p.wt that must succeed */
  p.story = (...args) => ok(p.run("story", args));
  p.sent = (spec) => shelf(p.dir, spec, "--git-dir", p.remote);
  /** a clone over a real transport: it holds only what branches and tags reach */
  p.clone = (name, branch = "feature/x") => {
    const dir = path.join(p.dir, name);
    gitIn(p.dir, "clone", "-q", "--no-local", "-c", "core.autocrlf=false", "-b", branch, p.remote, dir);
    for (const [key, value] of [["user.email", "b@example.com"], ["user.name", "b"], ["commit.gpgsign", "false"]]) gitIn(dir, "config", key, value);
    return dir;
  };
  return p;
}

module.exports = { scene };
