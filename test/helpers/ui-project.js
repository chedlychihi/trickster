// A UI project for the screenshot lane's journeys (test/unit/ui-look.test.js, test/unit/picture-steps-lane.test.js):
// server.js answers "<page.txt> <path>" after a short start, logging its pid; main says "before", the branch "after".
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { ROOT, gitIn, killIfOurs } = require("./project");
const { seed, command } = require("./lanes");
const { shipping, put } = require("./ship");
const { openStore } = require("../../scripts/story/store");
const { addStory } = require("../../scripts/story/stories");

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/**
 * It needs the gitignored node_modules/marker, so the Before worktree works only with node_modules linked into it.
 */
async function uiProject(t, { server, story = true, ui = {} } = {}) {
  const port = await freePort();
  const serve = command("server.js");
  const lane = { command: serve, url: `http://127.0.0.1:${port}`, pages: ["/", "/cart"], ...ui };
  let p;
  // before shipping(): t.after runs in order, so the project folder is still there for the sweep
  t.after(() => { if (p?.started) killIfOurs(p.started(), p.dir); });
  p = shipping(t, { ui: { screenshotLane: lane, lookStep: true } });
  p.port = port;
  p.pids = path.join(p.dir, "server-pids.txt");
  // the base worktree goes in the temp folder: inside p.dir, both sides' servers run under it for the cleanup
  p.env.TEMP = p.env.TMP = p.env.TMPDIR = path.join(p.dir, "tmp");
  fs.mkdirSync(p.env.TEMP);
  p.started = () => (fs.existsSync(p.pids) ? fs.readFileSync(p.pids, "utf8").trim().split("\n").map(Number) : []);
  p.worktrees = () => p.git("worktree", "list", "--porcelain").match(/^worktree /gm).length;
  put(p.wt, ".gitignore", ".trickster/\n.trickster-count-*\nnode_modules/\n");
  put(p.wt, "node_modules/marker/index.js", "module.exports = 'marker';\n");
  put(p.wt, "server.js", server || `const fs = require("node:fs");
require("marker");
fs.appendFileSync(${JSON.stringify(p.pids)}, process.pid + "\\n");
setTimeout(() => require("node:http").createServer((q, s) => s.end(fs.readFileSync("page.txt", "utf8").trim() + " " + q.url))
  .listen(${port}, "127.0.0.1"), 300);`);
  put(p.wt, "page.txt", "before");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "ui");
  p.git("reset", "--hard", "feature/x"); p.git("push", "-q", "origin", "main");
  p.commit("page.txt", "after");
  p.serve = serve;
  seed(p, [...p.config.lanes.map((lane) => lane.command), serve]);
  p.env.TRICKSTER_SCREENSHOTTER = path.join(ROOT, "test/helpers/fake-shooter.js");
  if (story) openStore(p.wt).change((list) => addStory(list, { title: "Cart page", kind: "other", branch: "feature/x" }));
  return p;
}
const pictures = (p) => openStore(p.wt).read().items[0].pictures || [];

module.exports = { uiProject, pictures };
