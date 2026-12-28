// The finished stories, each once, merged or closed (docs/specs/done-section.md, values 1 and 2, #1194): the one place that says which.
// The store already reads a story GitHub shows as merged as done, so it stands here before anybody wrote its end down.
const { mergedSince } = require("../story/changes");

const CLOSED = ["put into", "dropped"];
const ms = (at) => Date.parse(at) || 0; // no time: 0, so it stands last
const newestOf = (times) => times.reduce((max, one) => Math.max(max, ms(one)), 0);
const kept = new WeakMap(); // state -> its list

/** [{ item, merged, at, written, pr }], newest first; `at`: the newest merge, else the end; `written`: when this was written down, null: not yet */
function finishedOf(state) {
  if (kept.has(state)) return kept.get(state);
  const merges = mergedSince(state.facts, undefined, state.store.clone());
  const list = state.list.items.filter((item) => item.stage === "done" && !state.waits?.(item)).map((item) => {
    const end = item.resolution, facts = merges.get(item.id) || [];
    const seen = !end && state.list.view.prs?.[item.link?.pr];
    const github = seen?.state === "MERGED" ? seen : undefined;
    const merged = !CLOSED.includes(end?.kind) && Boolean(facts.length || end?.pr || end?.merged || github);
    const ended = item.doneAt || end?.at;
    const at = merged && facts.length ? newestOf(facts.map((fact) => fact.data?.at || fact.ts)) : ms(ended || (merged ? github?.mergedAt : undefined));
    const written = merged && facts.length ? newestOf(facts.map((fact) => fact.ts)) : end ? ms(ended) : null;
    const pr = merged ? end?.pr ?? facts.at(-1)?.data?.pr ?? item.link?.pr : undefined;
    return { item, merged, at, written, pr };
  }).sort((a, b) => b.at - a.at || b.item.id - a.item.id);
  kept.set(state, list);
  return list;
}

/** Written down after you last looked, or not written down yet */
const isNew = (entry, since) => entry.written === null || entry.written > since;

module.exports = { finishedOf, isNew };
