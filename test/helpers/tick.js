// #1192: `story tick <id>.<n> <commit>` needs a commit of the story's branch. For tests whose subject is not that check:
// the story's branch (made, and linked, when it has none) and its head.
const { gitIn } = require("./project");
const { openStore } = require("../../scripts/story/store");

function commitFor(dir, id) {
  const store = openStore(dir);
  const link = store.read().items.find((one) => one.id === Number(id)).link;
  const branch = link?.branch || `ticks/${id}`;
  try { gitIn(dir, "rev-parse", "--verify", "--quiet", branch); } catch { gitIn(dir, "branch", branch); }
  if (!link?.branch) store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === Number(id) ? { ...one, link: { ...one.link, pr: one.link?.pr ?? null, branch } } : one)) } }));
  return gitIn(dir, "rev-parse", branch).trim();
}

module.exports = { commitFor };
