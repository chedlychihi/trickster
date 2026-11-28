// Auto-ship (#228): a card-reviewer's APPROVED (hook agents-status, SubagentStop) starts a detached
// `trickster ship --story <id>` in the builder's hand-off worktree; the ship queue orders it (queue.js). Not started:
// no shippable hand-off (the story log says to ship by hand), a PR already linked (shipped by hand or before), or a
// live ship of that branch in the queue (a resumed reviewer). Tests: test/ship-gates.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { trustDir } = require("../lib/main-checkout");
const { readHandoff } = require("../story/handoffs");
const { editQueue } = require("./queue");

/** Starts the ship of story `id` or says why not → the line for the story's log */
function autoShip(root, store, id) {
  const story = store.read().items.find((one) => one.id === id);
  if (story?.link?.pr) return `auto-ship: PR #${story.link.pr} is already linked; not shipped again`;
  const handoff = readHandoff(store.dir, id);
  if (!handoff || handoff.status === "BLOCKED" || !fs.existsSync(handoff.worktree || "") || !fs.existsSync(handoff.prBody || ""))
    return `auto-ship: no shippable hand-off saved; ship it by hand (trickster ship --story ${id})`;
  let outcome = "running";
  // Checked and reserved under the queue's lock: a second APPROVED before the ship's own start sees the reservation
  editQueue(trustDir(root), (items) => {
    if (items.some((item) => item.branch === handoff.branch)) return items;
    const log = fs.openSync(path.join(store.dir, `auto-ship-${id}.log`), "w");
    let child;
    try {
      // TRICKSTER_AUTO_SHIP_EXEC: the tests' seam for a spawn that fails
      child = spawn(process.env.TRICKSTER_AUTO_SHIP_EXEC || process.execPath, [path.join(__dirname, "..", "..", "bin", "trickster.js"), "ship", "--title", story?.title || `Story ${id}`,
        "--body", handoff.prBody, "--story", String(id)], { cwd: handoff.worktree, detached: true, stdio: ["ignore", log, log], windowsHide: true, shell: false });
      child.on("error", () => {}); // a failed spawn has no pid (below); its error event must not crash the hook
      child.unref();
    } finally { fs.closeSync(log); }
    if (!child.pid) { outcome = "failed"; return items; }
    outcome = "started";
    return [...items, { id: `auto-ship-${child.pid}`, pid: child.pid, branch: handoff.branch, at: new Date().toISOString() }];
  });
  if (outcome === "failed") return `auto-ship: trickster ship of ${handoff.branch} could not start; ship it by hand (trickster ship --story ${id})`;
  return outcome === "started" ? `auto-ship: trickster ship of ${handoff.branch} started (log: auto-ship-${id}.log)` : `auto-ship: a ship of ${handoff.branch} is already running`;
}

module.exports = { autoShip };
