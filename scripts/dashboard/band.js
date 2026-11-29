// The In flight band (docs/specs/board-redesign.md "In flight band", target final-board-1440x900.png): foldable, above
// the board, drawn only while a run's process lives (run-rows.js isRunning, read at the draw). Folded, one line of run
// summaries. A row per running check, ship or train: elapsed against usual and Stop (today's stop action); left the
// pipeline graph from the record's `steps` and lanes, right the live console of the running (or first red) lane: its
// `tail` (the lane worker's last lines), 6 lines, escaped, ANSI colours mapped to tokens, file names only, a caret on
// the last line. Motion is CSS only (board.css), off under prefers-reduced-motion. Tests: test/board-redesign-band.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { esc, part } = require("./html");
const { isRunning, nameOf, usual, minutes, elapsed } = require("./run-rows");
const { laneStats } = require("./checks");

const STATES = { green: "done", skipped: "done", running: "running", red: "failed", stopped: "failed" };
const clock = (seconds) => `${Math.floor((seconds || 0) / 60)}:${String(Math.round((seconds || 0) % 60)).padStart(2, "0")}`;

/** One console line: ANSI colours to a class, escape codes gone, every path cut to its file name, escaped */
function consoleLine(raw, last) {
  const line = String(raw ?? "");
  const tone = /\u001b\[(?:1;)?31m/.test(line) || /^not ok\b/.test(line.replace(/\u001b\[[\d;]*m/g, "")) ? "red" : /\u001b\[(?:1;)?32m/.test(line) ? "green" : "";
  const plain = line.replace(/\u001b\[[\d;]*[A-Za-z]/g, "")
    // a path starts at a drive (C:\) or a root slash after a space, quote or bracket; its folders may hold spaces up to
    // the last separator. shortcut: two paths on one line with a space between them merge into the second's file name
    .replace(/(?:\b[A-Za-z]:[\\/]|(?<=^|[\s("'=[])[\\/])(?:[^\\/:"'<>()\n]*[\\/])*([^\\/\s:"'<>()]+)/g, "$1");
  return `<div class="con-line${tone ? ` ${tone}` : ""}" data-line${last ? " data-caret" : ""}>${esc(plain)}</div>`;
}

/** The graph's nodes: a train is its steps; a ship or check is its sync step, its lanes, then its other steps */
function nodesOf(run) {
  const steps = Array.isArray(run.steps) ? run.steps.filter((one) => one && typeof one.name === "string") : [];
  if (run.kind === "train") return steps;
  return [...steps.filter((one) => one.name === "sync"), ...run.lanes, ...steps.filter((one) => one.name !== "sync")];
}

function nodeHtml(node, run, stats, now) {
  const state = STATES[node.status] || "waiting";
  const typical = stats.get(node.name);
  const fill = state === "running" && node.startedAt && typical ? Math.min(1, (now - Date.parse(node.startedAt)) / 1000 / typical) : 0;
  const time = state === "running" && node.startedAt ? clock((now - Date.parse(node.startedAt)) / 1000) : node.seconds != null && state !== "waiting" ? clock(node.seconds) : "";
  return `<span class="node ${state}" data-node="${esc(node.name)}" data-state="${state}"${fill ? ` style="--p:${fill.toFixed(2)}"` : ""}>${esc(node.name)}${time ? `<small>${time}</small>` : ""}</span>`;
}

function rowHtml(run, state, stats) {
  const typical = usual(run, state.checks, state.now);
  const stopping = fs.existsSync(path.join(state.store.dir, "checks", `${run.id}.stop`));
  const focus = run.lanes.find((lane) => lane.status === "running" && lane.tail) || run.lanes.find((lane) => lane.status === "red" && lane.tail)
    || run.lanes.find((lane) => lane.status === "running") || run.lanes[0];
  const lines = [].concat(focus?.tail ?? []).flatMap((one) => String(one).split(/\r?\n/)).filter((one) => one.trim()).slice(-6);
  const item = state.list.items.find((one) => one.id === run.story);
  const graph = nodesOf(run).map((node) => nodeHtml(node, run, stats, state.now)).join('<i class="edge"></i>');
  const log = `/runs/${encodeURIComponent(run.id)}#${encodeURIComponent(focus?.name || "")}`;
  return `<article class="flight-row" data-check-running="${esc(run.id)}" data-name="${esc(nameOf(run))}" data-state="${stopping ? "stopping" : "running"}">`
    + `<div class="flight-left"><div class="row flight-head">${run.kind ? `<span class="pill">${esc(run.kind)}</span>` : ""}<b>${esc(nameOf(run))}</b>${item ? `<a class="muted ellipsis" href="/story/${item.id}">#${item.id} ${esc(item.title)}</a>` : ""}<span class="grow"></span><span class="elap muted"${typical ? ` style="--p:${Math.min(100, Math.round(100 * (state.now - Date.parse(run.at)) / 1000 / typical))}%"` : ""}>${elapsed(run.at, state.now)}${typical == null ? "" : ` · usual ${minutes(typical)}<i></i>`}</span>`
    + `${run.pid ? `<button data-stop${stopping ? " disabled" : ""}>${stopping ? "Stopping…" : "Stop"}</button>` : ""}</div>`
    + `<div class="graph" data-graph>${graph}</div></div><div class="console" data-console><div class="con-head"><span class="pulse a"></span><b>${esc(focus?.name || "")}</b><span>${run.story ? `#${Number(run.story)} · ` : ""}live</span><span class="grow"></span><a href="${esc(log)}">Full log →</a></div>`
    + `<div class="con-lines">${lines.map((line, i) => consoleLine(line, i === lines.length - 1)).join("") || '<div class="con-line muted" data-line data-caret>waiting for output</div>'}</div></div>`
    + `${run.pid ? `<div data-stop-box hidden>Stop ${esc(nameOf(run))}? Its result is lost. <button data-stop-send>Stop it</button><button data-stop-cancel>Keep running</button></div>` : ""}</article>`;
}

/** The band's html, or "" when nothing is in flight (its part stays, empty) */
function bandHtml(state) {
  const running = state.checks.filter((run) => isRunning(run, Date.now()) && isRunning(run, state.now));
  if (!running.length) return "";
  const stats = new Map(laneStats(state.checks.filter((run) => !running.includes(run))).map((one) => [one.name, one.runs ? one.total / one.runs : 0]));
  const summary = running.map((run) => {
    const now = run.lanes.find((lane) => lane.status === "running") || (run.steps || []).find((step) => step.status === "running");
    return `<span class="run-summary" data-run-summary>${esc(nameOf(run))}${now ? ` · ${esc(now.name)} running` : ""}</span>`;
  }).join("");
  return `<details class="inflight" data-inflight open><summary><span class="chev" aria-hidden="true"></span><b>In flight</b> <span class="count">${running.length}</span><span class="sum">${summary}</span><span class="grow"></span><a class="muted" href="/runs">All runs →</a></summary>${running.map((run) => rowHtml(run, state, stats)).join("")}</details>`;
}

const bandPart = (state) => part("inflight", bandHtml(state));

module.exports = { bandPart, bandHtml, consoleLine, nodesOf };
