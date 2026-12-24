// What every ask for a next step does (#1256 values 1 and 7): the merge that is due, then the ship. Its own file, above
// steps-plan and auto-ship, so that neither needs the other to start a merge. Tests: test/merge/next-step-merge.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const Ship = require("./auto-ship");
const { startCli } = require("./start-cli");
const { change, logOf } = require("../story/steps-merge");
const { factsBy } = require("../story/open-steps");

/** Starts `merge <pr> --auto` for story `id` when its approved row is trickster's and green (value 7), once per head */
function startMerge(root, store, id) {
  if (require("../lib/switches").get(root, "autoMerge").value !== "on") return;
  if (!factsBy(store.read(), store.clone()).get(id)?.some((fact) => fact.kind === "verdict" && fact.data?.verdict === "APPROVED")) return;
  const step = require("../story/steps-plan").stepsOf(store, { only: id }).steps.find((one) => one.item.id === id && one.row === "approved");
  const story = step?.story;
  if (!step || step.who !== "trickster" || step.waits || !story.pr || story.ship?.head !== story.built.head || story.ship.status !== "green") return;
  const main = require("../lib/main-checkout").mainCheckout(root) || root;
  const cli = startCli(main, store.dir);
  if (!cli) return;
  change(store.dir, (state) => {
    if (state.starts?.[id]?.head === story.head) return;
    const log = fs.openSync(logOf(store.dir, id), "w");
    try {
      const env = require("../lib/own-temp").putBack({ ...process.env, TRICKSTER_AGENT: "auto-merge" });
      const child = spawn(process.execPath, [cli, "merge", String(story.pr), "--auto"], { cwd: main, env, detached: true, stdio: ["ignore", log, log], windowsHide: true });
      child.on("error", () => {}); // no pid: the call says so
      child.unref();
      state.starts = { ...state.starts, [id]: { head: story.head, pid: child.pid || 0 } };
    } finally { fs.closeSync(log); }
  });
}

function autoShip(root, store, id, except = null) {
  startMerge(root, store, id);
  return Ship.autoShip(root, store, id, except);
}

/** Every story asked, or those of `ids` (the watch) → the new log lines. The session start passes `deadline` and `left`:
 * ships only (no merge start there), and a story its time does not reach goes into `left` */
function askShips(root, store, ids, { deadline, left } = {}) {
  return store.read().items.filter((item) => item.stage !== "done" && (!ids || ids.includes(item.id))).flatMap((item) => {
    if (deadline && Date.now() > deadline) { left?.add(item.id); return []; }
    return (deadline ? Ship.autoShip(root, store, item.id) : autoShip(root, store, item.id)) || [];
  });
}

module.exports = { autoShip, askShips, startMerge };
