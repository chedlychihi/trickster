// Auto-ship (#228): a card-reviewer's APPROVED (hook agents-status, SubagentStop) starts a detached
// `trickster ship --story <id>` in the builder's hand-off worktree; the ship queue orders it (queue.js). Not started:
// no shippable hand-off (the story log says to ship by hand), a PR already linked (shipped by hand or before), or a
// live ship of that branch in the queue (a resumed reviewer). Tests: test/ship-gates.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { readJson } = require("../lib/artifacts");
const { trustDir } = require("../lib/main-checkout");
const { pidAlive } = require("../lib/parent-watch");
const { readHandoff } = require("../story/handoffs");

/** Starts the ship of story `id` or says why not → the line for the story's log */
function autoShip(root, store, id) {
  const story = store.read().items.find((one) => one.id === id);
  if (story?.link?.pr) return `auto-ship: PR #${story.link.pr} is already linked; not shipped again`;
  const handoff = readHandoff(store.dir, id);
  if (!handoff || handoff.status === "BLOCKED" || !fs.existsSync(handoff.worktree || "") || !fs.existsSync(handoff.prBody || ""))
    return `auto-ship: no shippable hand-off saved; ship it by hand (trickster ship --story ${id})`;
  const queue = readJson(path.join(trustDir(root), "ship-queue.json"), { items: [] }, { warn: () => {} });
  if ((queue.items || []).some((item) => item.branch === handoff.branch && pidAlive(item.pid))) return `auto-ship: a ship of ${handoff.branch} is already running`;
  const log = fs.openSync(path.join(store.dir, `auto-ship-${id}.log`), "w");
  try {
    spawn(process.execPath, [path.join(__dirname, "..", "..", "bin", "trickster.js"), "ship", "--title", story?.title || `Story ${id}`,
      "--body", handoff.prBody, "--story", String(id)], { cwd: handoff.worktree, detached: true, stdio: ["ignore", log, log], windowsHide: true, shell: false }).unref();
  } finally { fs.closeSync(log); }
  return `auto-ship: trickster ship of ${handoff.branch} started (log: auto-ship-${id}.log)`;
}

module.exports = { autoShip };
