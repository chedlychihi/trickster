// Parent loops already in the story store (#407): doctor clears one link of each (a self-parent, or the lowest-numbered
// story's parent in a loop), names the ids, keeps sound links. One atomic store write; a clean store is not written.
// Tests: test/journeys/story-set-parent.test.js.
const { loopFrom } = require("./links");

/** The items with each loop's first link cleared, and the lines naming them */
function clearLoops(items) {
  const lines = [];
  let list = items;
  for (const item of [...items].sort((a, b) => a.id - b.id)) {
    const now = list.find((one) => one.id === item.id);
    const loop = now.parent ? loopFrom(list, now.id, now.parent) : null;
    if (!loop) continue;
    lines.push(`parent loop ${loop.map((id) => `#${id}`).join(" -> ")}: cleared #${now.id}'s main story #${now.parent}`);
    list = list.map((one) => { if (one.id !== now.id) return one; const { parent, ...rest } = one; return rest; });
  }
  return { list, lines };
}

/** doctor's lines: the loops cleared (or a note when the store can't be read) */
function repairLoops(root, config) {
  try {
    const lines = [];
    const store = require("./store").openStore(root, { config });
    store.change((list) => {
      const cleared = clearLoops(list.items);
      if (!cleared.lines.length) return { status: 200 };
      lines.push(...cleared.lines);
      return { status: 200, list: { ...list, items: cleared.list } };
    });
    return lines;
  } catch (error) {
    return [`note: parent loops not checked, the story store couldn't be read: ${String(error.message).replace(/\s+/g, " ").trim()}`];
  }
}

module.exports = { repairLoops, clearLoops };
