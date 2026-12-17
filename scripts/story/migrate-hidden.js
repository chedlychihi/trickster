// #732 repair (docs/specs/hidden-stories-reachable.md, Contract 5): the `hidden` flag is gone. Every item loses it; an open
// idea that had it gets `expiresAt: null` (no expiry: the expiry sweep declines by age only when expiresAt is unset or past)
// and stays until triaged. Every other field and item is kept; a second run finds nothing and writes nothing.
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");

/** Frees the stories of `<dir>/stories.json`; the notice (count of open ideas freed), or null when nothing carries the flag */
function freeHidden(dir) {
  const file = path.join(dir, "stories.json");
  return withLock(file, () => {
    const list = readJson(file, null);
    if (!Array.isArray(list?.items) || !list.items.some((item) => Object.hasOwn(item, "hidden"))) return null;
    let freed = 0;
    const items = list.items.map(({ hidden, ...item }) => {
      if (hidden === undefined) return item;
      if (!item.inbox) return item;
      freed += 1;
      return { ...item, expiresAt: null };
    });
    writeJson(file, { ...list, items });
    require("./copies").baseline(dir);
    return `stories: ${freed} idea${freed === 1 ? "" : "s"} an open batch had hidden ${freed === 1 ? "is" : "are"} in the Inbox now, with no expiry until triaged`;
  });
}

module.exports = { freeHidden };
