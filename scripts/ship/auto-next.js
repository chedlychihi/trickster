// What every ask for a next step does (#1256 values 1 and 7): the merge that is due, then the ship. Its own file, above
// steps-plan and auto-ship, so that neither needs the other to start a merge. Tests: test/merge/next-step-merge.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const Ship = require("./auto-ship");
const { startCli } = require("./start-cli");
const { change, read, logOf } = require("../story/steps-merge");
const { pidAlive } = require("../lib/parent-watch");
const { factsBy } = require("../story/open-steps");

/** May a risky PR merge by itself now (a night run or riskyMerge, and no Away hold)? */
function riskyOpen(root, config) {
  const { night, day } = require("./auto-merge").riskyTimes({ root, config });
  return (night || day) && !require("../lib/workflow-mode").awayHold(root, config, "merge");
}

/** #1289: the one retry of a start refused for risk by day asks what the approved row asks, itself */
function mayRetry(root, store, { item, story }) {
  if (!riskyOpen(root, store.config) || story.waitingOnUser || story.mainRed) return false;
  if (story.ci === "github" && story.run?.state !== "green") return false;
  if (story.review) return story.review === "APPROVED";
  const carried = require("./approval-carry").atHead({ root, config: store.config }, store, item, story.head);
  return Boolean(carried?.fact) && !Object.keys(carried.refused).length; // the merge gate carries the approval to this head
}

/** Starts `merge <pr> --auto` for story `id` when its approved row is trickster's and green (value 7), once per head;
 * once more for a row held as `risky` (#1289), and again for one held by a red main once it is green (#1288) */
function startMerge(root, store, id) {
  if (require("../lib/switches").get(root, "autoMerge").value !== "on") return;
  if (!factsBy(store.read(), store.clone()).get(id)?.some((fact) => fact.kind === "verdict" && fact.data?.verdict === "APPROVED")) return;
  const step = require("../story/steps-plan").stepsOf(store, { only: id }).steps.find((one) => one.item.id === id && ["approved", "merge-refused"].includes(one.row));
  const story = step?.story;
  if (!story?.pr || story.ship?.head !== story.built.head || story.ship.status !== "green") return;
  const retry = step.row === "merge-refused";
  if (retry ? !mayRetry(root, store, step) : step.who !== "trickster" || step.waits) return;
  const main = require("../lib/main-checkout").mainCheckout(root) || root;
  const cli = startCli(main, store.dir);
  if (!cli) return;
  change(store.dir, (state) => {
    const row = state.starts?.[id], same = row?.head === story.head;
    const red = same && row.held === "red" && !(row.pid && pidAlive(row.pid));
    if (red && story.route === "risky" && !riskyOpen(root, store.config)) return; // a risky and red hold needs both
    if (same ? !(red || (retry && row.held === "risky" && !row.again)) : retry) return;
    const log = fs.openSync(logOf(store.dir, id), "w");
    try {
      const env = require("../lib/own-temp").putBack({ ...process.env, TRICKSTER_AGENT: "auto-merge" });
      const child = spawn(process.execPath, [cli, "merge", String(story.pr), "--auto"], { cwd: main, env, detached: true, stdio: ["ignore", log, log], windowsHide: true });
      child.on("error", () => {}); // no pid: the call says so
      child.unref();
      state.starts = { ...state.starts, [id]: { head: story.head, pid: child.pid || 0, pr: story.pr, ...(retry && { again: true }) } };
    } finally { fs.closeSync(log); }
  });
}

/** Every held story is asked again, whichever event it is (#1289, #1288); while main is red its run is read first */
function retryMarked(root, store, but) {
  if (require("./main-red").redOf(store.dir)) require("./main-red").refresh(root, store.config);
  const marked = Object.entries(read(store.dir).starts || {}).filter(([id, row]) => (row.held === "red" || (row.held === "risky" && !row.again)) && !(row.pid && pidAlive(row.pid)) && Number(id) !== but);
  const open = marked.length && riskyOpen(root, store.config);
  for (const [id, row] of marked) if (row.held === "red" || open) startMerge(root, store, Number(id));
}

function autoShip(root, store, id, except = null) {
  startMerge(root, store, id);
  retryMarked(root, store, id);
  return Ship.autoShip(root, store, id, except);
}

/** Every story asked, or those of `ids` (the watch) → the new log lines. The session start passes `deadline` and `left`:
 * ships only (no merge start there), and a story its time does not reach goes into `left` */
function askShips(root, store, ids, { deadline, left } = {}) {
  if (!deadline) retryMarked(root, store);
  return store.read().items.filter((item) => item.stage !== "done" && (!ids || ids.includes(item.id))).flatMap((item) => {
    if (deadline && Date.now() > deadline) { left?.add(item.id); return []; }
    if (!deadline) startMerge(root, store, item.id);
    return Ship.autoShip(root, store, item.id) || [];
  });
}

module.exports = { autoShip, askShips, startMerge };
