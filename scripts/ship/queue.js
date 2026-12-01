// Ship queue: one merge at a time, with its lock and waiting entries.
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { pidAlive } = require("../lib/parent-watch");

/** The clone's ship queue changed under its lock: change(the live entries) → the new entries, returned */
function editQueue(trust, change) {
  const file = path.join(trust, "ship-queue.json");
  return withLock(file, () => {
    const queue = readJson(file, { items: [] });
    queue.items = change(queue.items.filter((item) => pidAlive(item.pid)));
    writeJson(file, queue);
    return queue.items;
  });
}

async function withTurn(ctx, run) {
  const entry = { id: randomUUID(), pid: process.pid, branch: ctx.branch, at: new Date().toISOString() };
  // #228: two branches ship at once; one branch waits for its own earlier ship
  const update = (change) => editQueue(ctx.trust, change).find((item) => item.branch === entry.branch)?.id === entry.id;
  // an auto-ship's place, held by the hook under this process's pid, becomes this entry, in its place
  update((items) => (items.some((item) => item.pid === process.pid) ? items.map((item) => (item.pid === process.pid ? entry : item)) : [...items, entry]));
  try {
    let said = false;
    while (!update((items) => items)) {
      if (!said) { console.log(`Ship queued: waiting for the earlier ship of ${entry.branch} in this clone`); said = true; }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return await run();
  } finally { update((items) => items.filter((item) => item.id !== entry.id)); }
}

module.exports = { withTurn, editQueue };
