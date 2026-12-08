// The In flight band (docs/specs/board-redesign.md "In flight band", target inflight-A.png on #342): foldable, above
// the board, drawn only while a run's process lives (run-rows.js isRunning, read at the draw) or an agent works. Folded,
// one line: "N checks · N agents" and the run and agent summaries. Under the runs sit the agent rows, two lines per agent
// (#story, short title; role, last file; Working, time; no Stop: no agent stop action exists). A run is named by its story and
// branch; its PR only while that PR is open (state.prs, the GitHub read). A row per running check, ship or train:
// elapsed against usual and Stop (today's stop action); left the
// pipeline graph from the record's `steps` and lanes, right the live console of the running (or first red) lane: its
// `tail` (the lane worker's last lines), 6 lines, escaped, ANSI colours mapped to tokens, file names only, a caret on
// the last line. Motion is CSS only (board.css), off under prefers-reduced-motion. Tests: test/board-redesign-band.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { esc, plural, shortTitle, briefOf, part, laneTime, checkOf } = require("./html");
const { isRunning, nameOf, usual, minutes, elapsed } = require("./run-rows");
const { roleColour } = require("./roles");
const { laneStats } = require("./checks");
const { dot, idPill, prLink, button, fold, section, row, raw, STATUSES, inlineForm } = require("./ui");
const { githubRepo } = require("./prs");

const STATES = Object.fromEntries(Object.entries(STATUSES).map(([status, mark]) => [status, mark.state]));

/** The run's name: its story, else its branch (a train), else its start time; never the PR (that is drawn only while open) */
const labelOf = (run) => (run.story ? `#${Number(run.story)}` : nameOf({ ...run, pr: null }));
const prOpen = (run, state) => Boolean(run.pr) && Array.isArray(state.prs) && state.prs.some((pr) => String(pr.number) === String(run.pr));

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
  const time = state === "running" && node.startedAt ? laneTime((now - Date.parse(node.startedAt)) / 1000) : node.seconds != null && state !== "waiting" ? laneTime(node.seconds) : "";
  return `<span class="node ${state}" data-node="${esc(node.name)}" data-state="${state}"${fill ? ` style="--p:${fill.toFixed(2)}"` : ""}>${esc(node.name)}${time ? `<small>${time}</small>` : ""}</span>`;
}

function rowHtml(run, state, stats) {
  const repo = githubRepo(state.root || path.dirname(state.store.dir));
  const typical = usual(run, state.checks, state.now);
  const stopping = fs.existsSync(path.join(state.store.dir, "checks", `${run.id}.stop`));
  const focus = run.lanes.find((lane) => lane.status === "running" && lane.tail) || run.lanes.find((lane) => lane.status === "red" && lane.tail)
    || run.lanes.find((lane) => lane.status === "running") || run.lanes[0];
  const lines = [].concat(focus?.tail ?? []).flatMap((one) => String(one).split(/\r?\n/)).filter((one) => one.trim()).slice(-6);
  const item = state.list.items.find((one) => one.id === run.story);
  const graph = nodesOf(run).map((node) => nodeHtml(node, run, stats, state.now)).join('<i class="edge"></i>');
  const log = `/runs/${encodeURIComponent(run.id)}#${encodeURIComponent(focus?.name || "")}`;
  const head = row({ look: "two", data: { "data-flight-head": "" },
    lead: raw(`${run.kind ? `<span class="pill">${esc(run.kind)}</span>` : ""}${run.story ? idPill({ id: run.story, stage: item?.stage, shape: "tag" }) : ""}`),
    text: raw(item ? `<a class="ellipsis" href="/story/${item.id}" title="${esc(item.title)}">${esc(shortTitle(item.title))}</a>` : run.story ? "" : `<span class="ellipsis">${esc(labelOf(run))}</span>`),
    sub: raw(`${run.story && run.branch ? `<span>${esc(run.branch)}</span> ` : ""}${prOpen(run, state) ? `<span data-run-pr>${prLink({ pr: run.pr, repo, check: item ? checkOf(item, state) : run, ci: state.prs.find((one) => String(one.number) === String(run.pr))?.ci, now: state.now })}</span>` : ""}`),
    meta: raw(`<span class="elap muted"${typical ? ` style="--p:${Math.min(100, Math.round(100 * (state.now - Date.parse(run.at)) / 1000 / typical))}%"` : ""}>${elapsed(run.at, state.now)}${typical == null ? "" : ` · usual ${minutes(typical)}<i></i>`}</span>`),
    actions: raw(run.pid ? button({ label: stopping ? "Stopping…" : "Stop", icon: "x", tone: "red", small: true, disabled: stopping, data: { "data-stop": "" } }) : "") });
  return `<article class="flight-row" data-check-running="${esc(run.id)}" data-name="${esc(nameOf(run))}" data-state="${stopping ? "stopping" : "running"}">`
    + `<div class="flight-left">${head}`
    + `<div class="graph" data-graph>${graph}</div></div><details class="console" data-console><summary><b>Console</b><span class="muted">${esc(focus?.name || "")} · ${run.story ? `#${Number(run.story)} · ` : ""}live</span><code class="con-last">${lines.length ? consoleLine(lines.at(-1), false).replace(/<[^>]*>/g, "") : "waiting for output"}</code></summary><div class="con-head"><span class="pulse a"></span><b>${esc(focus?.name || "")}</b><span>${run.story ? `#${Number(run.story)} · ` : ""}live</span><span class="grow"></span><a href="${esc(log)}">Full log →</a></div>`
    + `<div class="con-lines">${lines.map((line, i) => consoleLine(line, i === lines.length - 1)).join("") || '<div class="con-line muted" data-line data-caret>waiting for output</div>'}</div></details>`
    + `${run.pid ? inlineForm({ lead: `Stop ${labelOf(run)}? Its result is lost.`, hidden: true, data: { "data-stop-box": "" },
      submit: { label: "Stop it", type: "button", kind: "plain", data: { "data-stop-send": "" } }, cancel: { label: "Keep running", data: { "data-stop-cancel": "" } } }) : ""}</article>`;
}

/** The agent table: one line per running agent, "" without one */
function agentsHtml(state) {
  if (!state.agents.length) return "";
  const rows = state.agents.map((agent) => {
    const item = state.list.items.find((one) => one.id === agent.story);
    return row({ look: "two", data: { "data-agent": agent.role, "data-agent-row": agent.role, ...(agent.cloud ? { "data-cloud": "" } : {}) },
      lead: raw(dot({ status: "green", title: agent.role })),
      text: raw(`${item ? idPill({ id: item.id, stage: item.stage, shape: "tag", href: `/story/${item.id}` }) : ""}<span class="ellipsis" data-agent-title${item ? "" : " data-no-story"} title="${esc(item?.title || agent.job)}">${esc(item ? shortTitle(item.title) : agent.job)}</span>`),
      sub: raw(`<b style="color:${roleColour(agent.role, state)}">${esc(agent.role)}</b> · <span data-agent-file>${agent.cloud ? "cloud" : esc(briefOf(agent.doing))}</span>`),
      meta: raw(`<b>Working</b><span>${agent.since ? elapsed(agent.since, state.now) : ""}</span>`) });
  }).join("");
  return section({ title: "Agents", count: state.agents.length, look: "rule", body: rows, data: { "data-agents": "" } });
}

/** "Idle slot: #<id> is ready" per free builder slot of this clone's mode (#376, planner.js idleLines) */
function idleLines(state) {
  const mode = require("../lib/workflow-mode").currentMode(state.root, state.config);
  const running = state.agents.filter((agent) => agent.role === "builder").length;
  return require("../story/planner").idleLines(state.list, { facts: state.facts, clone: state.store.clone(), mode, running, hasCard: state.store.hasCard });
}

/** The band's html, or "" when nothing is in flight (its part stays, empty) */
function bandHtml(state) {
  const running = state.checks.filter((run) => isRunning(run, Date.now()) && isRunning(run, state.now));
  if (!running.length && !state.agents.length) return "";
  const stats = new Map(laneStats(state.checks.filter((run) => !running.includes(run))).map((one) => [one.name, one.runs ? one.total / one.runs : 0]));
  const summary = running.map((run) => {
    const now = run.lanes.find((lane) => lane.status === "running") || (run.steps || []).find((step) => step.status === "running");
    return `<span class="run-summary" data-run-summary>${esc(run.kind || "check")} ${esc(labelOf(run))}${now ? ` · ${esc(now.name)} running` : ""}</span>`;
  }).join("") + state.agents.map((agent) => `<span class="run-summary" data-agent-summary>${esc(agent.role)}${agent.story ? ` #${Number(agent.story)}` : ""}</span>`).join("")
    + idleLines(state).map((line) => `<span class="run-summary" data-idle-slot>${esc(line)}</span>`).join("");
  const counts = `${running.length ? `<span class="count" data-count="checks">${plural(running.length, "check")}</span>` : ""}${state.agents.length ? `<span class="count" data-count="agents">${plural(state.agents.length, "agent")}</span>` : ""}`;
  const head = `<b>In flight</b> ${counts}<span class="sum">${summary}</span><span class="grow"></span><a class="muted" href="/runs">All runs →</a>`;
  const checks = running.length ? section({ title: "Running checks", count: running.length, look: "rule", body: `<div class="flight-body">${running.map((run) => rowHtml(run, state, stats)).join("")}</div>` }) : "";
  return section({ look: "box", body: fold({ summary: head, open: true, body: checks + agentsHtml(state), data: { "data-inflight": "" } }) });
}

const bandPart = (state) => part("inflight", bandHtml(state));

module.exports = { bandPart, bandHtml, consoleLine, nodesOf };
