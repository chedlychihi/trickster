// Resolved work has its own day columns, outside the open story lanes.
const { esc, part } = require("./html");
const { href } = require("./filters");
const { kindLabel, shot } = require("./board-card");
const { parentChip } = require("./linked");
const { stageGlyph } = require("./stages");
const { minutes } = require("./run-rows");
const dayLabel = (at) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
// The Done trail's own green pill; the board card keeps its dot-and-text PR line (prPill)
function donePill(pr, repo) {
  return repo ? `<a class="done-pr" href="${esc(`https://github.com/${repo}/pull/${encodeURIComponent(pr)}`)}">PR #${esc(pr)}</a>` : `<span class="done-pr">PR #${esc(pr)}</span>`;
}
function doneCard(item, context) {
  const { state } = context, resolution = item.resolution;
  const target = resolution?.to;
  const check = state.checks.find((one) => one.story === item.id || (one.branch && one.branch === item.link?.branch));
  let trail = `Done ${esc(dayLabel(item.doneAt))}`;
  if (resolution?.kind === "done") trail = `Done in ${donePill(resolution.pr || item.link?.pr || "?", context.repo)}${check ? ` <span class="green">✓ ${minutes(check.seconds)}</span>` : ""}`;
  if (["moved", "duplicate"].includes(resolution?.kind)) trail = `${resolution.kind === "moved" ? "Moved to" : "Duplicate of"} <a class="id-pill" href="/story/${Number(target)}">#${Number(target)}</a>`;
  if (resolution?.kind === "wont-do") trail = `<span class="ellipsis" title="${esc(resolution.reason)}">Won't do: ${esc(resolution.reason)}</span>`;
  const title = item.title;
  return `<article class="done-card" data-done-story="${item.id}"><div class="row"><a class="id-pill" href="/story/${item.id}">✔ #${item.id}</a><span class="muted">${kindLabel(item.kind)}</span><span class="grow"></span><span class="faint">${esc(dayLabel(item.doneAt))}</span></div><a class="card-title" href="/story/${item.id}" title="${esc(title)}">${esc(title)}</a>${parentChip(item, state.list.items)}<div class="muted">${trail}</div>${item.pictures?.length ? `<span class="done-thumb">${shot(item.pictures.at(-1), "", "After")}</span>` : ""}</article>`;
}
function afterMerge(state, query, items, columns, where, context, card) {
  const done = items.filter((item) => where(item) === "done"), recent = done.filter((item) => state.now - Date.parse(item.doneAt) < 7 * 86400000);
  const shown = query.older ? done : recent;
  const days = new Map();
  for (const item of shown) {
    const key = new Date(item.doneAt || item.updatedAt).toLocaleDateString("en-CA");
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(item);
  }
  const sorted = [...days].sort(([a], [b]) => query.sort === "newest" ? b.localeCompare(a) : a.localeCompare(b));
  const body = sorted.map(([, rows]) => `<div class="done-day"><h3>${esc(dayLabel(rows[0].doneAt))}</h3>${rows.sort((a, b) => query.sort === "newest" ? Date.parse(b.doneAt) - Date.parse(a.doneAt) : query.sort === "num-desc" ? b.id - a.id : a.id - b.id).map((item) => doneCard(item, context)).join("")}</div>`).join("");
  return part("after-merge", `<section class="after-merge"><div class="row"><h2>After merge</h2><span class="grow"></span><span class="seg">${[["num", "# ↑"], ["num-desc", "# ↓"], ["newest", "Newest"]].map(([sort, label]) => `<a href="${esc(href(query, "sort", sort))}" aria-pressed="${(query.sort || "num") === sort}">${label}</a>`).join("")}</span></div><div class="after-lanes">${columns.map((stage) => `<section><h3>${esc(stage.label)}</h3>${items.filter((item) => where(item) === stage.id).map((item) => card(item, true)).join("")}</section>`).join("")}<section class="done-section"><h3>${stageGlyph("done")} Done · last 7 days <span class="done-count">${shown.length}</span></h3><div class="done-days">${body || '<p class="empty">Nothing finished in 7 days</p>'}</div></section></div>${!query.older && done.length > recent.length ? `<a href="${esc(href(query, "older", "1"))}">Show older</a>` : ""}</section>`);
}
module.exports = { afterMerge, doneCard, dayLabel };
