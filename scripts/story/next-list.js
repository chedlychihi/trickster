// One next list (story-pipeline R5, #1117). Pure snapshot ordering; the CLI alone reads and prints.
// Tests: test/story/story-next-list.test.js, test/unit/story-next-list.test.js.
const { PATH_SIZE } = require("./planner");
const { sorted } = require("./one-list");

/** The open stories in the one order (#1191), the ideas after them by number; `keep(item)` filters. The rest of the input is not read */
function orderOf({ list }, keep = () => true) {
  const open = [...sorted(list), ...list.items.filter((item) => item.inbox).sort((a, b) => a.id - b.id)].filter((item) => item.stage !== "done");
  return open.filter(keep).map((item) => item.id);
}

/** The next list: the first 6 To do stories of orderOf → [{ id, title }] */
function nextList(state) {
  const byId = new Map(state.list.items.map((item) => [item.id, item]));
  return orderOf(state, (item) => item.stage === "todo").slice(0, PATH_SIZE).map((id) => ({ id, title: byId.get(id).title }));
}

module.exports = { nextList, orderOf };
