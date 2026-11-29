// The Board's right rail (docs/specs/board-redesign.md "Rail", 300 px) and the Done fold under the grid. Rail: Agents and
// last runs (one line per agent, then a short timeline of the last runs, a branch's repeats once with ×N, one red cue
// per failure) and Waiting first use (stories with a first-use fact `waiting`, not Done; "Try: …" from the fact's data,
// Mark used). Done: folded to "Done N · latest #id title · age"; open, the rows newest first (✓, id, title, main story,
// PR, the last picture 84×48, age) and the "Closed without PR (N)" fold. Panel heads are fold buttons (board-keys.js keeps
// them). Every text escaped. Tests: test/board-redesign.test.js.
const { esc, ago, part } = require("./html");
const { isRunning, resultOf, nameOf } = require("./run-rows");
const { shot } = require("./board-card");
const { mainOf } = require("./filters");
const { stageGlyph } = require("./stages");

const CLOSED = ["moved", "duplicate", "wont-do"];
const fileOf = (text) => String(text ?? "").replace(/(?:\b[A-Za-z]:[\\/]|(?<=^|[\s("'=])[\\/]|\b(?=[\w.-]+[\\/]))(?:[^\\/:"'<>()\n\s]*[\\/])+([^\\/\s:"'<>()]+)/g, "$1");
const short = (since, now) => { const minutes = Math.max(0, Math.round((now - Date.parse(since)) / 60000)); return Number.isFinite(minutes) ? (minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h`) : ""; };

/** A foldable panel: its head button (chevron, title, count, the one-line summary shown when folded) and body */
const panel = (id, title, count, summary, body, open = true) => `<section class="panel" data-panel="${esc(id)}"><button type="button" class="panel-head" data-fold aria-expanded="${open}"><span class="chev" aria-hidden="true">▾</span><b>${title}</b>${count === null ? "" : `<span class="count">${count}</span>`}${summary ? `<span class="fold-sum muted">· ${summary}</span>` : ""}</button><div class="panel-body">${body}</div></section>`;

/** A story's id pill in its stage's glyph, or "" */
function idPill(state, id) {
  const item = state.list.items.find((one) => one.id === Number(id));
  return item ? `<a class="id-pill" href="/story/${item.id}">${stageGlyph(item.stage)}#${item.id}</a>` : "";
}

function agentsPanel(state) {
  const agents = state.agents.map((agent) => `<div class="agent-line" data-agent="${esc(agent.role)}"><span class="pulse"></span><b>${esc(agent.role)}</b>${idPill(state, agent.story)}<span class="muted ellipsis">${esc(fileOf(agent.doing || agent.job))}</span><span class="grow"></span><span class="muted">${esc(short(agent.since, state.now))}</span></div>`);
  for (const job of (state.jobs || []).filter((one) => one.state === "running")) {
    const item = state.list.items.find((one) => one.link?.branch === job.branch);
    agents.push(`<div class="agent-line" data-codex-job="${Number(job.id)}" data-agent="codex"><span class="pulse"></span><b>codex</b>${idPill(state, item?.id)}<span class="muted ellipsis">Codex job running</span></div>`);
  }
  const finished = state.checks.filter((run) => !isRunning(run, state.now));
  const seen = new Map();
  for (const run of finished) {
    const key = run.branch || run.id;
    if (seen.has(key)) seen.get(key).n += 1; else seen.set(key, { run, n: 1 });
  }
  const runs = [...seen.values()].slice(0, 5).map(({ run, n }) => {
    const result = resultOf(run, state.now), item = state.list.items.find((one) => one.id === run.story);
    const red = run.lanes.filter((lane) => lane.status === "red").map((lane) => lane.name).join(", ");
    const pill = result === "failed" ? '<span class="pill red">failed</span>' : result === "passed" ? '<span class="pill green">passed</span>' : '<span class="pill">stopped</span>';
    return `<div class="tl-row" style="--d:var(--${result === "failed" ? "red" : result === "passed" ? "green" : "muted"})"><div><a href="/runs/${esc(run.id)}">${item ? `#${item.id} ${esc(item.title)}` : esc(nameOf(run))}</a>${n > 1 ? ` ×${n}` : ""} ${pill}</div><span class="muted">${red ? `${esc(red)} · ` : ""}${esc(ago(run.at, state.now))}</span></div>`;
  }).join("");
  const running = state.checks.some((run) => isRunning(run, state.now));
  const body = `${agents.join("") || `<p class="muted">${running ? "No agent at work" : "Nothing running · <code>trickster check</code>"}</p>`}${runs ? `<div class="tl">${runs}</div>` : '<p class="muted">No runs yet</p>'}`;
  const summary = state.agents.map((agent) => `${esc(agent.role)}${agent.story ? ` #${Number(agent.story)}` : ""}`).join(" · ") || (finished.length ? esc(nameOf(finished[0])) : "no runs");
  return part("rail-agents", panel("agents", "Agents and last runs", state.agents.length, summary, body));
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
  const rows = firstUses(state).map((one) => `<div class="first-use-row" data-first-use="${one.item.id}"><span class="id">#${one.item.id}</span><span class="ellipsis"><a href="/story/${one.item.id}">${esc(one.item.title)}</a>${one.try ? `<span class="try ellipsis">Try: ${esc(one.try)}</span>` : ""}</span><button type="button" data-mark-used data-story-id="${one.item.id}">Mark used</button></div>`);
  return part("first-use", panel("first-use", "Waiting first use", rows.length, firstUses(state).slice(0, 1).map((one) => `#${one.item.id} ${esc(one.try || one.item.title)}`).join("") || "none", rows.join("") || '<p class="muted">Nothing waits for a first use</p>'));
}

/** keep: the board's filters (who, main story, milestone) */
function doneFold(state, keep = () => true) {
  const done = state.list.items.filter((item) => item.level !== "main" && item.stage === "done" && keep(item));
  const at = (item) => Date.parse(item.doneAt || item.resolution?.at || item.updatedAt) || 0;
  const shipped = done.filter((item) => !CLOSED.includes(item.resolution?.kind)).sort((a, b) => at(b) - at(a));
  const closed = done.filter((item) => CLOSED.includes(item.resolution?.kind)).sort((a, b) => at(b) - at(a));
  const row = (item) => {
    const main = mainOf(item, state.list.items), pr = item.resolution?.pr || item.link?.pr, picture = (item.pictures || []).at(-1);
    return `<div class="done-row" data-done-row="${item.id}"><span class="green">✓</span><span class="id">#${item.id}</span><a class="ellipsis" href="/story/${item.id}">${esc(item.title)}</a><span class="muted ellipsis">${main ? esc(main.title) : ""}</span><span>${pr ? `<span class="pr-green">PR #${esc(pr)}</span>` : ""}</span><span class="done-thumb">${picture ? shot(picture, "After") : ""}</span><span class="muted">${esc(ago(new Date(at(item)).toISOString(), state.now))}</span></div>`;
  };
  const why = (item) => ({ moved: `moved to #${item.resolution.to}`, duplicate: `duplicate of #${item.resolution.to}`, "wont-do": `declined${item.resolution.reason ? `: ${item.resolution.reason}` : ""}` })[item.resolution.kind];
  const closedRows = closed.map((item) => `<div class="closed-row"><span class="id">#${item.id}</span><a class="ellipsis" href="/story/${item.id}">${esc(item.title)}</a><span class="muted ellipsis">${esc(why(item))}</span></div>`).join("");
  const latest = shipped[0];
  const summary = latest ? `latest #${latest.id} ${esc(latest.title)} · ${esc(ago(new Date(at(latest)).toISOString(), state.now))}` : "nothing shipped yet";
  const closedFold = panel("closed", `Closed without PR (${closed.length})`, null, "", closedRows || '<p class="muted">None</p>', false);
  return part("done", panel("done", "Done", shipped.length, summary, `<div class="done-list">${shipped.map(row).join("")}</div>${closedFold}`, false));
}

module.exports = { agentsPanel, firstUsePanel, firstUses, doneFold, panel };
