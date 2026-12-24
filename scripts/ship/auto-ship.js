// Auto-ship (#228, #1256 value 1): a head that waits for its ship (steps-ship.js: built on the GitHub route, approved on
// the local one) with no ship row starts a detached `trickster ship --story <id>` in its branch's worktree; the ship queue
// orders it (queue.js). Asked at every agent end, approval, collect, refact and by the watch, so no event is lost. Not
// started: in Light; no worktree or PR text (the story log says to ship by hand); concerns or an open part; another agent on
// the story; a dirty or other worktree; a live ship of the branch; after two starts at the head that died without a row.
// A line goes to the story log only when it changes. Tests: test/ship/ship-gates.test.js, test/ship/risky-approval.test.js,
// test/ship/next-step-{github,local}.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");
const { trustDir, mainCheckout } = require("../lib/main-checkout");
const { readHandoff } = require("../story/handoffs");
const { editQueue } = require("./queue");
const { readJson } = require("../lib/artifacts");

const PAUSED = ["MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD", "REVERT_HEAD"];
const git = (cwd, args) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, timeout: 20000, stdio: ["ignore", "pipe", "ignore"] }).trim();

/** Why the hand-off worktree is not safe to ship from now, else null */
function busy(store, id, worktree, branch, command, except = null) {
  const agents = readJson(path.join(store.dir, "agents-active.json"), [], { warn: () => {} });
  const gone = require("../story/agent-pulse").goneBy(store.root, store.config); // #1256 value 6: one that stopped unreported holds the ship for a while only
  if (Array.isArray(agents) && agents.some((one) => String(one?.job ?? "").startsWith(`#${id} `) && !(except && one.agentId === except) && !gone(one, store.now()))) return `an agent is still working there; ship it after (${command})`;
  try {
    if (git(worktree, ["branch", "--show-current"]) !== branch) return "the worktree is not on that branch";
    const paused = git(worktree, ["rev-parse", "--path-format=absolute", ...PAUSED.flatMap((name) => ["--git-path", name])]).split(/\r?\n/);
    if (paused.some((one) => fs.existsSync(one)) || git(worktree, ["status", "--porcelain", "--untracked-files=no"]))
      return "the worktree has uncommitted changes or a merge in progress";
  } catch { return "the worktree has uncommitted changes or a merge in progress"; } // git cannot read it: never ship blind
  return null;
}

/** The folder of this clone that has `branch` checked out, else null */
function worktreeOf(root, branch) {
  try {
    const block = git(root, ["worktree", "list", "--porcelain"]).split(/\r?\n\r?\n/).find((one) => one.split(/\r?\n/).includes(`branch refs/heads/${branch}`));
    return block ? /^worktree (.+)$/m.exec(block)[1].trim() : null;
  } catch { return null; }
}

/** What to do about story `id` → the line for its log, or null when no head waits for a ship */
function decide(root, store, id, except, dry = false) {
  const list = store.read();
  const story = list.items.find((one) => one.id === id);
  if (!story) return null;
  const facts = require("../story/open-steps").factsBy(list, store.clone()).get(id) || [];
  const Steps = require("../story/steps-ship");
  const due = Steps.triggerOf(store, story, facts);
  if (!due || require("../lib/workflow-mode").profileOf(root, store.config).builders === 0) return null;
  const { head, branch, fact } = due;
  const { shipsOf, containsIn } = require("../story/open-steps");
  const runs = require("../lib/runs").read(path.join(store.dir, "runs.jsonl"));
  if (shipsOf(id, fact, branch, head, runs, containsIn(root)).done) return null; // green: shipped; red: a call, never a second start
  const handoff = readHandoff(store.dir, id);
  const own = handoff && handoff.branch === branch ? handoff : null;
  let body = own?.prBody && fs.existsSync(own.prBody) ? own.prBody : "";
  if (!body) try {
    const file = path.join(require("../story/handoff-folder").handoffDir(mainCheckout(root), store.config), `${id}-pr-body.md`);
    if (fs.existsSync(file)) body = file;
  } catch { body = ""; } // no usable handoffDir: the call below
  const command = `trickster ship --title "<title>" --body "${body || own?.prBody || "<file>"}" --story ${id}`;
  const worktree = own?.worktree && fs.existsSync(own.worktree) ? own.worktree : branch && worktreeOf(root, branch);
  if (!body || !worktree || own?.status === "BLOCKED") return `auto-ship: no shippable hand-off saved (no worktree or PR text ${id}-pr-body.md); ship it by hand (${command})`;
  if (due.concerns) return `auto-ship: ${branch} skipped: built with concerns; the main conversation reads them first`;
  if (Steps.openPart(story)) return `auto-ship: ${branch} skipped: a part of the story is still open (${command})`;
  const lower = require("../story/on-top").waits(store, id); // #1273: no run is counted while it waits
  if (lower) return `auto-ship: ${branch} skipped: ${lower}`;
  const why = busy(store, id, worktree, branch, command, except); // except: the reviewer whose own verdict command asks (still running)
  if (why) return `auto-ship: ${branch} skipped: ${why}`;
  const cli = require("./start-cli").startCli(mainCheckout(root) || root, store.dir);
  if (!cli) return `auto-ship: ${branch} skipped: no verified pinned copy to ship with; ship it by hand (${command})`;
  if (dry) return null; // asked only why it would not start
  let title = story.title || `Story ${id}`;
  const { isTyped, choreTitle, refOf } = require("../story/clone");
  if (!isTyped(title) && require("../lib/commit-words").unseen(mainCheckout(root) || root, { subject: title }).strict) title = choreTitle(title, refOf(id, store.clone()));
  let outcome = "running";
  // Checked and reserved under the queue's lock: a second ask before the ship's own start sees the reservation
  editQueue(trustDir(root), (items) => {
    if (items.some((item) => item.branch === branch)) return items;
    if (Steps.startsAt(store.read().items.find((one) => one.id === id), head) >= 2) { outcome = "gave up"; return items; }
    const log = fs.openSync(path.join(store.dir, `auto-ship-${id}.log`), "w");
    let child;
    try {
      // TRICKSTER_AUTO_SHIP_EXEC: the tests' seam for a spawn that fails
      child = spawn(process.env.TRICKSTER_AUTO_SHIP_EXEC || process.execPath, [cli, "ship", "--title", title,
        "--body", body, "--story", String(id)], { cwd: worktree, env: require("../lib/own-temp").putBack({ ...process.env }), detached: true, stdio: ["ignore", log, log], windowsHide: true, shell: false });
      child.on("error", () => {}); // a failed spawn has no pid (below); its error event must not crash the hook
      child.unref();
    } finally { fs.closeSync(log); }
    if (!child.pid) { outcome = "failed"; return items; }
    outcome = "started";
    return [...items, { id: `auto-ship-${child.pid}`, pid: child.pid, branch, at: new Date().toISOString() }];
  });
  if (outcome === "gave up") return null; // the call for pr-shipper is openSteps' (steps-ship.js)
  if (outcome === "failed") return `auto-ship: trickster ship of ${branch} could not start; ship it by hand (${command})`;
  return outcome === "started" ? `auto-ship: trickster ship of ${branch} started (log: auto-ship-${id}.log, head ${head.slice(0, 9)})` : `auto-ship: a ship of ${branch} is already running`;
}

/** Starts the ship of story `id` if one is due, and logs a new line on the story → that line, else null */
function autoShip(root, store, id, except = null) {
  const line = decide(root, store, id, except);
  if (!line) return null;
  const Stories = require("../story/stories"), Management = require("../story/management");
  const text = line.slice(0, 300);
  const last = require("../story/steps-ship").logs(store.read().items.find((one) => one.id === id)).at(-1)?.text;
  if (last === text && !text.includes(" started ")) return null;
  const now = store.now();
  store.change((list) => Stories.withItem(list, String(id), (item) => Management.logReport(item, text, { by: "hook", now }), { now }));
  return line;
}

/** Why no ship of story `id` would start now (the log line), else null; starts nothing (#1256 value 9) */
const whyNot = (root, store, id) => decide(root, store, id, null, true);

module.exports = { autoShip, whyNot };
