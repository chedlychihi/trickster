const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { pidAlive } = require("../lib/parent-watch");

async function withTurn(ctx, run) {
  const file = path.join(ctx.trust, "ship-queue.json");
  const entry = { id: randomUUID(), pid: process.pid, branch: ctx.branch, at: new Date().toISOString() };
  const update = (change) => withLock(file, () => {
    const queue = readJson(file, { items: [] });
    queue.items = change(queue.items.filter((item) => pidAlive(item.pid)));
    writeJson(file, queue);
    return queue.items[0]?.id === entry.id;
  });
  update((items) => [...items, entry]);
  try {
    let said = false;
    while (!update((items) => items)) {
      if (!said) { console.log("Ship queued: waiting for the earlier ship in this clone"); said = true; }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return await run();
  } finally { update((items) => items.filter((item) => item.id !== entry.id)); }
}

module.exports = { withTurn };
