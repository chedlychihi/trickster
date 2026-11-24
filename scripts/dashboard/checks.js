// Checks and Runs (spec "Screens"): the check results `trickster check` leaves in <state>/checks/ (phase 5's lanes).
// Checks: each lane's latest result, then the insights over the kept results (how often a lane was red, the lanes a
// retry turned green, the slowest lanes). Runs: every check run newest first, its lanes and time; one run's page with
// each lane's result and the tail of its output. No results: "No checks yet". Tests: test/phase6-dashboard.test.js.
const { esc, ago, plural } = require("./html");

const seconds = (value) => `${Math.round((Number(value) || 0) * 10) / 10} s`;
const pill = (status) => `<span class="pill ${esc(status)}">${esc(status)}</span>`;
const NONE = '<section class="card"><p class="empty">No checks yet: <code>trickster check</code> records each run here.</p></section>';

/** Pure: per lane over the runs (newest first): { name, latest, at, runs, red, retried, avg } */
function laneStats(runs) {
  const lanes = new Map();
  for (const run of runs) {
    for (const lane of run.lanes) {
      const one = lanes.get(lane.name) || { name: lane.name, latest: lane, at: run.at, runId: run.id, runs: 0, red: 0, retried: 0, total: 0 };
      one.runs += 1;
      one.red += lane.status === "red" ? 1 : 0;
      one.retried += lane.status === "green" && (lane.attempts?.length || 0) > 1 ? 1 : 0;
      one.total += Number(lane.seconds) || 0;
      lanes.set(lane.name, one);
    }
  }
  return [...lanes.values()].map((one) => ({ ...one, avg: one.total / one.runs }));
}

/** The Checks page */
function checksPage(state) {
  if (!state.checks.length) return NONE;
  const stats = laneStats(state.checks);
  const latest = stats.map((one) => `<div class="lane" data-lane="${esc(one.name)}" data-state="${esc(one.latest.status)}"><b>${esc(one.name)}</b> ${pill(one.latest.status)}${one.latest.reason ? ` <span class="muted">${esc(one.latest.reason)}</span>` : ""} <span class="faint">${seconds(one.latest.seconds)} · ${esc(ago(one.at, state.now))}</span> <a href="/runs/${esc(one.runId)}">run</a></div>`).join("");
  const rows = (items, text) => items.map((one) => `<li>${esc(one.name)} ${text(one)}</li>`).join("") || '<li class="empty">none</li>';
  const failing = stats.filter((one) => one.red).sort((a, b) => b.red / b.runs - a.red / a.runs);
  const retried = stats.filter((one) => one.retried);
  const slowest = [...stats].sort((a, b) => b.avg - a.avg).slice(0, 5);
  return `<section class="card"><h2>Latest result per lane</h2>${latest}</section><div class="grid">`
    + `<section class="card" data-insight="fail-rate"><h2>Red runs</h2><ul>${rows(failing, (one) => `${one.red} of ${one.runs} red`)}</ul></section>`
    + `<section class="card" data-insight="retried"><h2>Green after a retry (flaky)</h2><ul>${rows(retried, (one) => plural(one.retried, "time"))}</ul></section>`
    + `<section class="card" data-insight="slowest"><h2>Slowest lanes</h2><ul>${rows(slowest, (one) => `${seconds(one.avg)} on average`)}</ul></section></div>`
    + `<p class="faint">${plural(state.checks.length, "run")} kept (state.retentionDays: ${esc(state.config.state.retentionDays)})</p>`;
}

/** The Runs page */
function runsPage(state) {
  if (!state.checks.length) return '<section class="card"><p class="empty">No runs yet: <code>trickster check</code> records each run here.</p></section>';
  return `<section class="card"><table class="runs"><thead><tr><th>When</th><th>Result</th><th>Lanes</th><th>Time</th></tr></thead><tbody>${state.checks.map((run) => `<tr data-run="${esc(run.id)}"><td><a href="/runs/${esc(run.id)}">${esc(ago(run.at, state.now))}</a></td><td>${pill(run.red ? "red" : "green")}</td><td>${run.lanes.map((lane) => `${esc(lane.name)} ${pill(lane.status)}`).join(" ")}</td><td>${seconds(run.seconds)}</td></tr>`).join("")}</tbody></table></section>`;
}

/** One run's page; null when there is no such run */
function runPage(state, id) {
  const run = state.checks.find((one) => one.id === id);
  if (!run) return null;
  return `<p class="faint">${esc(run.at)} · ${seconds(run.seconds)}</p>${run.lanes.map((lane) => `<section class="card" data-lane="${esc(lane.name)}" data-state="${esc(lane.status)}"><h2>${esc(lane.name)} ${pill(lane.status)}</h2>`
    + `<p>${seconds(lane.seconds)}${lane.reason ? ` · ${esc(lane.reason)}` : ""}${lane.failCount ? ` · ${esc(lane.failCount)} failing` : ""}${(lane.attempts?.length || 0) > 1 ? ` · ${plural(lane.attempts.length, "attempt")}` : ""}</p>`
    + `${lane.output ? `<pre>${esc(String(lane.output).slice(-8000))}</pre>` : ""}</section>`).join("")}`;
}

module.exports = { checksPage, runsPage, runPage, laneStats };
