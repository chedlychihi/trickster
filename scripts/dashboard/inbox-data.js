// Additive Inbox fields on state and stream rows (#941). The sweep's proposal supplies the home and size.
const { triageOf } = require("../story/sweep");

const words = (text) => new Set(String(text || "").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
const SKIP = new Set(["the", "and", "for", "with", "from", "that", "this", "its", "are"]);

function inboxFields(state) {
  const items = state.list.items;
  // Snoozed ideas need the same proposal when opened in Later; this never writes or wakes a story.
  const proposals = new Map(triageOf(items.map((item) => ({ ...item, snoozeUntil: null, snoozeOn: null })), { now: state.now }).map((entry) => [entry.id, entry]));
  const titles = items.map((item) => ({ item, words: words(item.title) }));
  return Object.fromEntries(items.filter((item) => item.stage === "inbox").map((item) => {
    const proposal = proposals.get(item.id);
    const proposed = items.find((one) => one.id === proposal?.main && one.level === "main" && one.stage !== "done");
    const tokens = [...words(item.title)].filter((word) => !SKIP.has(word));
    const similar = titles.filter(({ item: other }) => other.id !== item.id && other.stage !== "inbox")
      .map(({ item: other, words: theirs }) => ({ id: other.id, shared: tokens.filter((word) => theirs.has(word)) }))
      .filter((one) => one.shared.length >= 2).sort((a, b) => b.shared.length - a.shared.length || a.id - b.id).slice(0, 3)
      .map(({ id, shared }) => ({ id, reason: `same words in the title: ${shared.slice(0, 4).join(", ")}` }));
    return [item.id, { proposedHome: proposed?.id ?? null, quickWin: ["S", "M"].includes(proposal?.size), similar }];
  }));
}

module.exports = { inboxFields };
