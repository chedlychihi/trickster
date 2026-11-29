// The Board's right rail (docs/specs/board-redesign.md "Rail", 300 px) and the Done fold under the grid. Rail: Agents and
// last runs (one line per agent, then a short timeline of the last runs, a branch's repeats once with ×N, one red cue
// per failure) and Waiting first use (stories with a first-use fact `waiting`, not Done; "Try: …" from the fact's data,
// Mark used). Done: folded to "Done N · latest #id title · age"; open, the rows newest first (✓, id, title, main story,
// PR, the last picture 84×48, age) and the "Closed without PR (N)" fold. Panel heads are fold buttons (board-keys.js keeps
// them). Every text escaped. Tests: test/board-redesign.test.js.
const { esc, ago, part } = require("./html");
const { isRunning, resultOf, nameOf, minutes } = require("./run-rows");
const { agentRows } = require("./run-rows");
const { shot, shortLabel } = require("./board-card");
const { mainOf } = require("./filters");

const CLOSED = ["moved", "duplicate", "wont-do"];

/** A foldable panel: its head button (chevron, title, count, the one-line summary shown when folded) and body */
const panel = (id, title, count, summary, body, open = true) => `<section class="panel" data-panel="${esc(id)}"><button type="button" class="panel-head" data-fold aria-expanded="${open}"><span class="chev" aria-hidden="true">▾</span><b>${title}</b>${count === null ? "" : `<span class="count">${count}</span>`}${summary ? `<span class="fold-sum muted">· ${summary}</span>` : ""}</button><div class="panel-body">${body}</div></section>`;

function agentsPanel(state, registry) {
  const finished = state.checks.filter((run) => !isRunning(run, state.now));
  const seen = new Map();
  for (const run of finished) {
    const key = run.branch || run.id;
    if (seen.has(key)) seen.get(key).n += 1; else seen.set(key, { run, n: 1 });
  }
  const runs = [...seen.values()].slice(0, 5).map(({ run, n }) => {
    const result = resultOf(run, state.now);
    return `<a class="run-line${result === "failed" ? " failed" : ""}" href="/runs/${esc(run.id)}"><span class="run-mark ${result}">${result === "failed" ? "✕" : result === "passed" ? "✓" : "■"}</span><span class="ellipsis">${esc(nameOf(run))}</span>${n > 1 ? `<span class="muted">×${n}</span>` : ""}<span class="grow"></span><span class="muted">${minutes(run.seconds)} · ${esc(ago(run.at, state.now))}</span></a>`;
  }).join("");
  const running = state.checks.filter((run) => isRunning(run, state.now)).length;
  const agents = agentRows(state, registry);
  const body = `${agents || `<p class="muted">${running ? "" : "Nothing running · <code>trickster check</code>"}</p>`}<div class="rail-sub muted">Last runs <a href="/runs">All runs →</a></div>${runs || '<p class="muted">No runs yet</p>'}`;
  return part("rail-agents", panel("agents", "Agents and last runs", state.agents.length, `${state.agents.length} agents · ${finished.length ? esc(nameOf(finished[0])) : "no runs"}`, body));
}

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

function firstUsePanel(state) {
  const rows = firstUses(state).map((one) => `<div class="first-use-row" data-first-use="${one.item.id}"><a href="/story/${one.item.id}"><b>#${one.item.id}</b> ${esc(one.item.title)}</a>${one.try ? `<span class="muted">Try: ${esc(one.try)}</span>` : ""}<button type="button" data-mark-used data-story-id="${one.item.id}">Mark used</button></div>`);
  return part("first-use", panel("first-use", "Waiting first use", rows.length, rows.length ? `${rows.length} waiting` : "none", rows.join("") || '<p class="muted">Nothing waits for a first use</p>'));
}

/** keep: the board's filters (who, main story, milestone) */
function doneFold(state, keep = () => true) {
  const done = state.list.items.filter((item) => item.level !== "main" && item.stage === "done" && keep(item));
  const at = (item) => Date.parse(item.doneAt || item.resolution?.at || item.updatedAt) || 0;
  const shipped = done.filter((item) => !CLOSED.includes(item.resolution?.kind)).sort((a, b) => at(b) - at(a));
  const closed = done.filter((item) => CLOSED.includes(item.resolution?.kind)).sort((a, b) => at(b) - at(a));
  const row = (item) => {
    const main = mainOf(item, state.list.items), pr = item.resolution?.pr || item.link?.pr, picture = (item.pictures || []).at(-1);
    return `<div class="done-row" data-done-row="${item.id}"><span class="green">✓</span><a href="/story/${item.id}"><b>#${item.id}</b> ${esc(item.title)}</a>${main ? `<span class="parent-chip" title="${esc(main.title)}">${esc(shortLabel(main))}</span>` : ""}<span class="grow"></span>${pr ? `<span class="pill">PR #${esc(pr)}</span>` : ""}${picture ? `<span class="done-thumb">${shot(picture, "After")}</span>` : ""}<span class="muted">${esc(ago(new Date(at(item)).toISOString(), state.now))}</span></div>`;
  };
  const why = (item) => ({ moved: `moved to #${item.resolution.to}`, duplicate: `duplicate of #${item.resolution.to}`, "wont-do": `declined${item.resolution.reason ? `: ${item.resolution.reason}` : ""}` })[item.resolution.kind];
  const closedRows = closed.map((item) => `<div class="closed-row"><a href="/story/${item.id}"><b>#${item.id}</b> ${esc(item.title)}</a><span class="muted">${esc(why(item))}</span></div>`).join("");
  const latest = shipped[0];
  const summary = latest ? `latest #${latest.id} ${esc(latest.title)} · ${esc(ago(new Date(at(latest)).toISOString(), state.now))}` : "nothing shipped yet";
  const closedFold = panel("closed", `Closed without PR (${closed.length})`, null, "", closedRows || '<p class="muted">None</p>', false);
  return part("done", panel("done", "Done", shipped.length, summary, `<div class="done-list">${shipped.map(row).join("")}</div>${closedFold}`, false));
}

module.exports = { agentsPanel, firstUsePanel, firstUses, doneFold, panel };
