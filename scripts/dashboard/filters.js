// Board query keys are allowlisted against the current model. Counts in the head never use this predicate.
const order = (a, b) => (a.order ?? a.id) - (b.order ?? b.id) || a.id - b.id;
const mainsOf = (items) => items.filter((item) => item.level === "main").sort(order);
function mainOf(item, items) {
  const seen = new Set([item.id]);
  let parent = items.find((one) => one.id === item.parent);
  while (parent && !seen.has(parent.id)) {
    if (parent.level === "main") return parent;
    seen.add(parent.id);
    parent = items.find((one) => one.id === parent.parent);
  }
  return null;
}
const codexOf = (item, state) => item.agent === "codex" || (state.jobs || []).some((job) => job.branch && job.branch === item.link?.branch)
  || (state.codexCards || []).some((card) => Number(card.story) === item.id && card.for === "codex");
function queryOf(query, state, columns) {
  const params = query instanceof URLSearchParams ? query : new URLSearchParams(query || "");
  const values = { who: ["mine", "codex"], main: ["none", ...mainsOf(state.list.items).map((item) => String(item.id))],
    milestone: state.list.items.map((item) => item.milestone).filter(Boolean), group: ["main", "off"], stage: ["inbox", ...columns.map((stage) => stage.id)],
    col: ["inbox", "hold", ...columns.map((stage) => stage.id)], needs: ["1"], sort: ["num", "num-desc", "newest"], older: ["1"] };
  return Object.fromEntries(Object.entries(values).filter(([key, known]) => known.includes(params.get(key))).map(([key]) => [key, params.get(key)]));
}
function matches(item, state, query, needs) {
  return (!query.who || (query.who === "mine" ? item.by === "you" || needs.has(item.id) : codexOf(item, state)))
    && (!query.main || String(mainOf(item, state.list.items)?.id || "none") === query.main)
    && (!query.milestone || item.milestone === query.milestone)
    && (!query.needs || needs.has(item.id));
}
// Use literal & in these local links; each value is URL encoded before the complete attribute is escaped.
const href = (query, key, value) => {
  const next = { ...query };
  if (value == null) delete next[key]; else next[key] = value;
  const text = Object.entries(next).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
  return text ? `?${text}` : "/";
};
module.exports = { order, mainsOf, mainOf, codexOf, queryOf, matches, href };
