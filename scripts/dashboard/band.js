// The In flight band (docs/specs/dashboard-plan.md "Board (part 2)", dashboard-look.md "In flight"; target
// dashboard-plan-1.png): a fold above the board, kept per browser. Its first row is the goal (board-head.js), then the
// Agents (two lines each; no Stop: no agent stop action exists) and the Running checks, one folded row per run, then the
// folded last 3 runs. Nothing running: one calm line. A run is drawn only while its process lives (run-rows.js isRunning,
// read at the draw), named by its story and branch, its PR only while that PR is open. A click on its row opens its lane
// cells, Stop (one confirm) and the console of the red or running lane: its `tail` (the lane worker's last lines), 6
// lines, escaped, ANSI colours mapped to tokens, file names only. A run with a red lane is open from the start.
// Tests: test/dashboard/in-flight.test.js, test/board-redesign-band.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { esc, plural, shortTitle, briefOf, part, checkOf, sinceAttrs } = require("./html");
const { isRunning, nameOf, usual, minutes, elapsed, lanePills, recentRuns } = require("./run-rows");
const { goalRow } = require("./board-head");
const { roleColour } = require("./roles");
const { dot, idPill, prLink, pill, button, fold, section, row, raw, inlineForm } = require("./ui");
const { githubRepo } = require("./prs");

/** The run's name: its story, else its branch (a train), else its start time; never the PR (that is drawn only while open) */
const labelOf = (run) => (run.story ? `#${Number(run.story)}` : nameOf({ ...run, pr: null }));
const prOpen = (run, state) => Boolean(run.pr) && Array.isArray(state.prs) && state.prs.some((pr) => String(pr.number) === String(run.pr));
const stepOf = (run) => (run.lanes.find((lane) => lane.status === "running") || (run.steps || []).find((step) => step.status === "running"))?.name || "";
const time = (at, now) => `<span ${sinceAttrs(at)}>${elapsed(at, now)}</span>`;
const calm = (text) => `<p class="calm muted" data-calm>${text}</p>`;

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

function jobHtml(run, state) {
  const repo = githubRepo(state.root || path.dirname(state.store.dir));
  const typical = usual(run, state.checks, state.now);
  const stopping = fs.existsSync(path.join(state.store.dir, "checks", `${run.id}.stop`));
  const red = run.lanes.some((lane) => lane.status === "red");
  const focus = run.lanes.find((lane) => lane.status === "red" && lane.tail) || run.lanes.find((lane) => lane.status === "running" && lane.tail)
    || run.lanes.find((lane) => lane.status === "red") || run.lanes.find((lane) => lane.status === "running") || run.lanes[0];
  const lines = [].concat(focus?.tail ?? []).flatMap((one) => String(one).split(/\r?\n/)).filter((one) => one.trim()).slice(-6);
  const item = state.list.items.find((one) => one.id === run.story);
  const passed = run.lanes.filter((lane) => lane.status === "green").length;
  const head = row({ look: "two", data: { "data-flight-head": "" },
    lead: raw(`${pill({ text: stopping ? "Stopping" : red ? "Lane failed" : "In progress", status: stopping ? "faint" : red ? "red" : "running" })}${run.story ? idPill({ id: run.story, stage: item?.stage, shape: "tag", href: `/story/${Number(run.story)}` }) : ""}`),
    text: raw(`<span class="ellipsis" title="${esc(item?.title)}">${esc(item ? item.title : labelOf(run))}</span>`),
    sub: raw([run.kind || "check", run.story ? run.branch : "", stepOf(run)].filter(Boolean).map(esc).join(" · ")
      + (prOpen(run, state) ? ` <span data-run-pr>${prLink({ pr: run.pr, repo, check: item ? checkOf(item, state) : run, ci: state.prs.find((one) => String(one.number) === String(run.pr))?.ci, now: state.now })}</span>` : "")),
    meta: raw(`${run.lanes.length ? `<b>${passed} of ${plural(run.lanes.length, "lane")} passed</b>` : ""}<span class="elap muted"${typical ? ` style="--p:${Math.min(100, Math.round(100 * (state.now - Date.parse(run.at)) / 1000 / typical))}%"` : ""}>total ${time(run.at, state.now)}${typical == null ? "" : ` · usual ${minutes(typical)}<i></i>`}</span>`) });
  const stop = !run.pid ? "" : `<div class="job-stop">${button({ label: stopping ? "Stopping…" : "Stop", icon: "x", tone: "red", small: true, disabled: stopping, data: { "data-stop": "" } })}`
    + `${inlineForm({ lead: `Stop ${labelOf(run)}? Its result is lost.`, hidden: true, data: { "data-stop-box": "" },
      submit: { label: "Stop it", type: "button", kind: "plain", data: { "data-stop-send": "" } }, cancel: { label: "Keep running", data: { "data-stop-cancel": "" } } })}</div>`;
  const log = `/runs/${encodeURIComponent(run.id)}#${encodeURIComponent(focus?.name || "")}`;
  const failed = focus?.status === "red";
  const consoleHtml = `<div class="console" data-console><div class="con-head">${failed ? "" : '<span class="pulse a"></span>'}<b>${esc(focus?.name || "")}</b><span>${failed ? "failed" : "live"}</span><span class="grow"></span><a href="${esc(log)}">Full log →</a></div>`
    + `<div class="con-lines">${lines.map((line, i) => consoleLine(line, !failed && i === lines.length - 1)).join("") || `<div class="con-line muted" data-line${failed ? ">no output" : " data-caret>waiting for output"}</div>`}</div></div>`;
  return `<article class="flight-row" data-check-running="${esc(run.id)}" data-name="${esc(nameOf(run))}" data-state="${stopping ? "stopping" : "running"}">`
    + `${fold({ summary: head, open: red, body: `<div class="job-body"><div class="job-lanes">${lanePills(run)}${stop}</div>${consoleHtml}</div>`, data: { "data-job": "", "data-fold-key": `job-${run.id}` } })}</article>`;
}

/** The agent rows: one per running agent, a calm line without one */
function agentsHtml(state) {
  const rows = state.agents.map((agent) => {
    const item = state.list.items.find((one) => one.id === agent.story);
    return row({ look: "two", data: { "data-agent": agent.role, "data-agent-row": agent.role, ...(agent.cloud ? { "data-cloud": "" } : {}) },
      lead: raw(dot({ status: "running", title: agent.role })),
      text: raw(`${item ? idPill({ id: item.id, stage: item.stage, shape: "tag", href: `/story/${item.id}` }) : ""}<span class="ellipsis" data-agent-title${item ? "" : " data-no-story"} title="${esc(item?.title || agent.job)}">${esc(item ? shortTitle(item.title) : agent.job)}</span>`),
      sub: raw(`<b style="color:${roleColour(agent.role, state)}">${esc(agent.role)}</b> · <span data-agent-file>${agent.cloud ? "cloud" : esc(briefOf(agent.doing))}</span>`),
      meta: raw(`<b>Working</b>${agent.since ? time(agent.since, state.now) : ""}`) });
  }).join("");
  return section({ title: "Agents", count: state.agents.length, look: "rule", body: rows || calm("No agent is running."), data: { "data-agents": "" } });
}

/** "Idle slot: #<id> is ready" per free builder slot of this clone's mode (#376, planner.js idleLines) */
function idleLines(state) {
  const mode = require("../lib/workflow-mode").currentMode(state.root, state.config);
  const running = state.agents.filter((agent) => agent.role === "builder").length;
  return require("../story/planner").idleLines(state.list, { facts: state.facts, clone: state.store.clone(), mode, running, hasCard: state.store.hasCard, store: state.store, config: state.config, ...require("../story/planner").knobsOf(state) });
}

/** The folded last 3 finished runs, with the way to all of them */
function recentHtml(state, registry) {
  const { count, rows, summary } = recentRuns(state, registry, 3);
  return fold({ summary: `<b>Recent runs</b> <span class="count">${count}</span><span class="muted">${summary}</span><span class="grow"></span><a href="/runs">All runs →</a>`,
    body: rows || '<p class="calm muted">No runs yet</p>', data: { "data-recent-runs": "", "data-fold-key": "recent-runs" } });
}

const CHIPS = 4, CUT = 28; // the chip budget of the summary (1024-1440 px) and the longest chip text; the rest sits behind "+N more" (#890)
/** One summary chip on one line: a text over CUT characters is cut to CUT - 1 plus an ellipsis, the full text on hover */
const chip = (data, text) => `<span class="run-summary" ${data} title="${esc(text)}">${esc(text.length > CUT ? `${text.slice(0, CUT - 1)}…` : text)}</span>`;
/** The first CHIPS chips, then the rest hidden behind a "+N more" button (assets/board-chips.js toggles it) */
const chipsHtml = (chips) => chips.slice(0, CHIPS).join("") + (chips.length > CHIPS
  ? `<span data-sum-rest hidden>${chips.slice(CHIPS).join("")}</span><button type="button" class="sum-more" data-sum-more aria-expanded="false">+${chips.length - CHIPS} more</button>` : "");

function bandHtml(state, registry) {
  const running = state.checks.filter((run) => isRunning(run, Date.now()) && isRunning(run, state.now));
  const agents = state.agents.length;
  const summary = chipsHtml([...running.map((run) => chip("data-run-summary", `${run.kind || "check"} ${labelOf(run)}${stepOf(run) ? ` · ${stepOf(run)} running` : ""}`)),
    ...state.agents.map((agent) => chip("data-agent-summary", `${agent.role}${agent.story ? ` #${Number(agent.story)}` : ""}`)),
    ...idleLines(state).map((line) => chip("data-idle-slot", line))]);
  const counts = `${agents ? `<span class="count" data-count="agents">${plural(agents, "agent")}</span>` : ""}${running.length ? `<span class="count" data-count="checks">${plural(running.length, "check")}</span>` : ""}`;
  const checks = section({ title: "Running checks", count: running.length, look: "rule", body: running.map((run) => jobHtml(run, state)).join("") || calm("No check is running.") });
  const jobs = running.length || agents ? agentsHtml(state) + checks : calm("Nothing is running.");
  return section({ look: "box", data: { "data-band-box": "" }, body: fold({ summary: `<b data-band-label>In flight</b> ${counts}<span class="sum">${summary}</span>`, open: true,
    body: goalRow(state) + jobs + recentHtml(state, registry), data: { "data-inflight": "", "data-fold-key": "inflight" } }) });
}

const bandPart = (state, registry) => part("inflight", bandHtml(state, registry));

module.exports = { bandPart, bandHtml, consoleLine };
