// The finished stories the board does not hold, read on request (docs/specs/keep-light.md, values 3 and 4, #1175):
// GET /api/done, one page of them newest first, and GET /api/find, the search's finished matches. Reads only.
const { rowOf, finishedAt } = require("./rows");
const { flat } = require("./data");

const PAGE = 30, FOUND = 6, TEXT = 200;
const ms = (at) => Date.parse(at) || 0; // no finish time: 0, so it stands last
const newest = (a, b) => ms(finishedAt(b)) - ms(finishedAt(a)) || b.id - a.id;
const finished = (state) => state.list.items.filter((item) => item.stage === "done" && !state.waits?.(item)).sort(newest);
const listed = (item) => ({ ...rowOf(flat(item)), ...(finishedAt(item) ? { doneAt: finishedAt(item) } : {}) });

/** ?since=<ms>&after=<doneAt>,<id> → { rows, total }; total counts the whole range */
function done(state, params) {
  const since = Number(params.get("since")) || 0;
  const range = finished(state).filter((item) => !since || ms(finishedAt(item)) > since);
  const [at, id] = String(params.get("after") ?? "").split(",");
  const rest = id === undefined ? range : range.filter((item) => ms(finishedAt(item)) < ms(at) || (ms(finishedAt(item)) === ms(at) && item.id < Number(id)));
  return { rows: rest.slice(0, PAGE).map(listed), total: range.length };
}

const cut = (value) => (typeof value === "string" && value.length > TEXT ? `${value.slice(0, TEXT - 1)}…` : value);

/** ?q=<words> → { rows }: at most 6, by title, short title, number, kind and tag, as the page matches its open ones */
function find(state, params) {
  const q = String(params.get("q") ?? "").trim().toLowerCase();
  if (!q) return { rows: [] };
  const number = /^#?(\d+)$/.exec(q)?.[1];
  const hit = (item) => String(item.id) === number || [item.short, item.title, `#${item.id}`, item.tag, item.kind].filter(Boolean).join(" ").toLowerCase().includes(q);
  const rows = finished(state).filter(hit).sort((a, b) => (String(b.id) === number) - (String(a.id) === number)).slice(0, FOUND);
  return { rows: rows.map((item) => Object.fromEntries(Object.entries(listed(item)).map(([key, value]) => [key, cut(value)]))) };
}

module.exports = { done, find };
