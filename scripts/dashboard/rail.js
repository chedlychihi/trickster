// The Board's panels under the grid (docs/specs/board-redesign.md "Board"): Waiting first use (stories with a first-use fact
// `waiting`, not Done; "Try: …" from the fact's data, Mark used; not drawn at 0 stories) and the Done panel, always open (#370):
// its head "Done N" beside the All / With PR / Closed without PR segments (board-keys.js shows the pressed view) and every row newest first (✓, id, title, main story, PR, the last picture 84×48,
// age), then the "Closed without PR" sub-header and rows in the same columns with a neutral reason pill in place of the PR.
// The rail (Agents and last runs) is gone: running agents are in the In flight band (band.js), the last run is in the
// header (topbar.js). Panel heads are fold buttons (board-keys.js keeps them). Every text escaped. Tests: test/board-redesign*.test.js.
const { esc, ago, part } = require("./html");
const { shot } = require("./board-card");
const { mainOf } = require("./filters");
const { idPill, prLink, pill } = require("./ui");
const { checkOf } = require("./html");
const { githubRepo } = require("./prs");

const CLOSED = ["moved", "duplicate", "wont-do"];

/** A foldable panel: its head button (chevron, title, count, the one-line summary shown when folded), `bar` (html beside the head) and body */
const panel = (id, title, count, summary, body, open = true, bar = "") => `<section class="panel" data-panel="${esc(id)}"><button type="button" class="panel-head" data-fold aria-expanded="${open}"><span class="chev" aria-hidden="true">▾</span><b>${title}</b>${count === null ? "" : `<span class="count">${count}</span>`}${summary ? `<span class="fold-sum muted">· ${summary}</span>` : ""}</button>${bar}<div class="panel-body">${body}</div></section>`;

/** The stories waiting for their first use: [{ item, try }] from each story's last first-use fact */
function firstUses(state) {
  const last = new Map();
  for (const fact of state.facts) {
    if (fact.kind !== "first-use") continue;
    const found = /^(?:([a-z])-)?(\d+)$/.exec(String(fact.story ?? ""));
    if (found && !(found[1] && found[1] !== state.store.clone())) last.set(Number(found[2]), fact.data || {});
  }
  return [...last].filter(([, data]) => data.value === "waiting").map(([id, data]) => ({ item: state.list.items.find((one) => one.id === id), try: data.try }))
    .filter((one) => one.item && one.item.stage !== "done");
}

/** Waiting first use; its part stays, empty, while no story waits */
function firstUsePanel(state) {
  const uses = firstUses(state);
  if (!uses.length) return part("first-use", "");
  const rows = uses.map((one) => `<div class="first-use-row" data-first-use="${one.item.id}">${idPill({ id: one.item.id, stage: one.item.stage, shape: "tag" })}<span class="ellipsis"><a href="/story/${one.item.id}">${esc(one.item.title)}</a>${one.try ? `<span class="try ellipsis">Try: ${esc(one.try)}</span>` : ""}</span><button type="button" data-mark-used data-story-id="${one.item.id}">Mark used</button></div>`);
  return part("first-use", panel("first-use", "Waiting first use", rows.length, uses.slice(0, 1).map((one) => `#${one.item.id} ${esc(one.try || one.item.title)}`).join(""), rows.join("")));
}

/** keep: the board's filters (who, main story, milestone) */
function doneFold(state, keep = () => true, lazy = false) {
  const repo = githubRepo(state.root || require("node:path").dirname(state.store.dir));
  const done = state.list.items.filter((item) => item.level !== "main" && item.stage === "done" && keep(item) && !require("../story/moves").oldDone(item, state.config, state.now));
  const at = (item) => Date.parse(item.doneAt || item.resolution?.at || item.updatedAt) || 0;
  const shipped = done.filter((item) => !CLOSED.includes(item.resolution?.kind)).sort((a, b) => at(b) - at(a));
  const closed = done.filter((item) => CLOSED.includes(item.resolution?.kind)).sort((a, b) => at(b) - at(a));
  const why = (item) => ({ moved: `moved to #${item.resolution.to}`, duplicate: `duplicate of #${item.resolution.to}`, "wont-do": `declined${item.resolution.reason ? `: ${item.resolution.reason}` : ""}` })[item.resolution.kind];
  // one row, seven cells: mark, id, title, main story, PR or reason, picture, age
  const row = (item, mark, result) => {
    const main = mainOf(item, state.list.items), picture = (item.pictures || []).at(-1);
    return `<span data-cell>${mark}</span><span data-cell>${idPill({ id: item.id, stage: item.stage, shape: "tag" })}</span><a data-cell class="ellipsis" href="/story/${item.id}" title="${esc(item.title)}">${esc(item.title)}</a><span data-cell class="muted ellipsis">${main ? esc(main.title) : ""}</span><span data-cell>${result}</span><span data-cell class="done-thumb">${picture ? shot(picture, "After") : ""}</span><span data-cell data-time class="muted nowrap" title="${esc(ago(new Date(at(item)).toISOString(), state.now))}">${esc(ago(new Date(at(item)).toISOString(), state.now))}</span>`;
  };
  const shippedRows = (lazy ? [] : shipped).map((item) => {
    const pr = item.resolution?.pr || item.link?.pr;
    return `<div class="done-row" data-done-row="${item.id}">${row(item, '<span class="green">✓</span>', pr ? prLink({ pr, repo, check: checkOf(item, state), ci: state.prs?.find((one) => String(one.number) === String(pr))?.ci, now: state.now }) : "")}</div>`;
  }).join("");
  const closedRows = (lazy ? [] : closed).map((item) => `<div class="done-row closed-row" data-closed-row="${item.id}">${row(item, "–", `<span data-reason>${pill({ text: why(item), status: "faint" })}</span>`)}</div>`).join("");
  const closedHead = closed.length ? `<div class="closed-head" data-closed-head><b>Closed without PR</b><span class="count">${closed.length}</span><span class="muted ellipsis" data-closed-hint title="newest first · same columns, the reason in place of the PR">newest first · same columns, the reason in place of the PR</span></div>` : "";
  const segment = (id, label, n) => `<button type="button" data-done-seg="${id}" aria-pressed="${id === "all"}">${label} ${n}</button>`;
  const segs = `<span class="seg done-segs" data-done-segs>${segment("all", "All", done.length)}${segment("pr", "With PR", shipped.length)}${segment("closed", "Closed without PR", closed.length)}</span>`;
  // not a fold: a plain head, the list one box that scrolls inside (board-truth.css)
  return part("done", `<section class="panel" data-panel="done"><div class="panel-head" data-done-head><b>Done</b><span class="count">${done.length}</span></div>${segs}<div class="panel-body"><div class="done-list" data-scroll>${lazy ? `<button type="button" class="ghost" data-lazy-load="done">Show the ${done.length} done</button>` : `${shippedRows}${closedHead}${closedRows}`}</div></div></section>`).replace('data-part="done"', lazy ? 'data-part="done" data-lazy="done"' : 'data-part="done"');
}

module.exports = { firstUsePanel, firstUses, doneFold, panel };
