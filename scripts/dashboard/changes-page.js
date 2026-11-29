// What changed (`/changes`, #293; docs/specs/board-redesign.md "What changed", target final-changes.png): the merges by
// main story since a point (`?since=handoff|24h|7d`, the last session hand-off by default), a side rail with the since
// choice, a proportional bar of merges per main story and the versions. The page function is whatChangedPage
// (changesPage is Codex's). Every text is escaped. Tests: test/what-changed.test.js.
const { esc } = require("./html");
const { whatChanged, sincePoint } = require("../story/changes");
const stale = require("../lib/stale");

const CHOICES = [["handoff", "Last hand-off"], ["24h", "24 h"], ["7d", "7 days"]];
const COLOURS = ["var(--accent)", "var(--violet)", "var(--stage-merge)", "var(--stage-checks)", "var(--blue)", "var(--muted)"];

const prLinks = (prs) => prs.map((pr) => `<span class="pr-green">PR #${pr}</span>`).join(" ");
const storyLinks = (ids) => ids.map((id) => `<a class="mono muted" href="/story/${id}">#${id}</a>`).join(" ");

function lineHtml(line) {
  return `<div class="change-row${line.folded ? " folded" : ""}" data-change><span class="t">${esc(line.text)}</span><span>${prLinks(line.prs)}</span><span>${storyLinks(line.stories)}</span></div>`;
}

function whatChangedPage(state) {
  const pick = CHOICES.some(([id]) => id === state.query?.get?.("since")) ? state.query.get("since") : "handoff";
  const since = sincePoint(pick, { session: state.session, now: state.now });
  const groups = whatChanged({ items: state.list.items, facts: state.facts, since, clone: state.store.clone() });
  const count = (group) => group.lines.reduce((sum, line) => sum + line.prs.length, 0);
  const total = groups.reduce((sum, group) => sum + count(group), 0);
  const name = (group) => (group.main ? esc(group.main.title) : "No main story");
  const list = groups.map((group) => `<section class="box changes-group" data-change-group="${group.main?.id ?? "none"}"><div class="gh">${group.main ? `<a class="id-pill" href="/story/${group.main.id}">#${group.main.id}</a>` : ""}<b>${name(group)}</b><span class="count">${count(group)}</span></div>${group.lines.map(lineHtml).join("")}</section>`).join("")
    || `<p class="empty">Nothing merged since ${esc(since.slice(0, 16).replace("T", " "))}</p>`;
  const segs = groups.map((group, i) => `<i style="flex:${count(group)};background:${COLOURS[i % COLOURS.length]}" title="${name(group)} ${count(group)}"></i>`).join("");
  const legend = groups.map((group, i) => `<span><b style="color:${COLOURS[i % COLOURS.length]}">■</b> ${name(group)} ${count(group)}</span>`).join("");
  const pin = stale.mainPin(state.root);
  const versions = `<div class="changes-versions"><b>Versions</b><span class="muted">main pins ${esc(pin || "?")}</span><span${stale.older(stale.VERSION, pin) ? ' class="amber"' : ' class="muted"'}>dashboard runs ${esc(stale.VERSION)}${stale.older(stale.VERSION, pin) ? ` · <code>${esc(stale.dashboardFix)}</code>` : " ✓"}</span></div>`;
  const choice = `<span class="seg">${CHOICES.map(([id, label]) => `<a href="?since=${id}" aria-pressed="${id === pick}">${label}</a>`).join("")}</span>`;
  return `<div class="changes-page"><p class="muted">since ${pick === "handoff" ? "the last hand-off" : CHOICES.find(([id]) => id === pick)[1]} · ${esc(since.slice(0, 16).replace("T", " "))}</p><div class="withside"><div class="col-stack">${list}</div>`
    + `<aside class="box col-stack changes-rail">${choice}<div><b>${total} ${total === 1 ? "PR" : "PRs"} merged</b><div class="pbar">${segs}</div><div class="col-stack legend-list">${legend}</div></div>${versions}</aside></div></div>`;
}

module.exports = { whatChangedPage };
