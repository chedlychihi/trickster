// Dashboard Codex section: the jobs and their cards as escaped HTML.
const { esc } = require("./html");
const { settings } = require("../codex/settings");
const { readJob } = require("../codex/jobs");
const Cards = require("../story/cards");

const enabled = (state) => settings(state.config).enabled;

function codexPage(state) {
  if (!enabled(state)) return '<p class="empty">Codex is off; nothing done.</p>';
  const rows = state.list.items.flatMap((item) => {
    const card = Cards.readCard(state.store.dir, item.id);
    const job = readJob(state.store, item.id);
    if (!job && (!card || card.for === "builder")) return [];
    const status = job?.state || "available";
    return [`<article class="card" data-codex-job="${esc(item.id)}" data-codex-state="${esc(status)}">
<h2><a href="/story/${esc(item.id)}">#${esc(item.id)} ${esc(item.title)}</a></h2><p>${esc(status)}</p>
${job ? `<p>${esc(job.branch)} · ${esc(job.worktree)}</p><p>${esc(job.reason || "")}</p><a href="/codex/${esc(item.id)}/changes">Changes</a>` : ""}
<details><summary>Job card</summary><pre>${esc(card?.text || "No card")}</pre></details></article>`];
  });
  return `<section data-codex-inbox>${rows.join("") || '<p class="empty">No Codex jobs or cards.</p>'}</section>`;
}

function changesPage(state, id) {
  if (!enabled(state)) return '<p class="empty">Codex is off; nothing done.</p>';
  const job = readJob(state.store, id);
  if (!job) return null;
  let diff;
  try { diff = require("../codex/tree").changes(job); } catch (error) { diff = `Changes unavailable: ${error.message}`; }
  return `<section class="card"><h2>Changes for #${esc(id)}</h2><p>${esc(job.state)} · ${esc(job.branch)}</p><pre>${esc(diff)}</pre></section>`;
}

module.exports = { enabled, codexPage, changesPage };
