// Running and finished checks share one rule, including a record left behind by a crashed check process.
const fs = require("node:fs");
const path = require("node:path");
const { esc, ago } = require("./html");
const { roleColour } = require("./roles");
const { stageGlyph } = require("./stages");
const { waitingIn } = require("./registry");
const pendingLane = (lane) => ["running", "waiting"].includes(lane.status);
const alive = (pid) => { if (!Number.isInteger(pid) || pid <= 0) return false; try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };
const isRunning = (run, now = Date.now()) => (run.lanes.some(pendingLane) || (run.steps || []).some(pendingLane)) && (Number.isInteger(run.pid) && run.pid > 0 ? alive(run.pid) : now - Date.parse(run.at) < 12 * 3600000);
const resultOf = (run, now) => run.stopped || (run.lanes.some(pendingLane) && !isRunning(run, now)) ? "stopped" : run.red || run.lanes.some((lane) => lane.status === "red") ? "failed" : "passed";
const nameOf = (run) => run.pr ? `PR #${run.pr}` : run.branch || `check ${new Date(run.at || 0).toLocaleTimeString("en-GB")}`;
const minutes = (seconds) => `${Math.max(0, Math.round((seconds || 0) / 60))} min`;
const elapsed = (at, now) => minutes((now - Date.parse(at)) / 1000);
const ageOf = (at, now) => ago(at, Date.parse(at) + Math.max(0, Math.round((now - Date.parse(at)) / 60000)) * 60000);
// A filled dot carries its mark in --bg (look.css); an open one draws the mark in its colour.
const marks = { green: ["✓", "green", true], red: ["✕", "red", true], running: ["●", "amber", true], waiting: ["○", "faint"], stopped: ["■", "faint"], skipped: ["✓", "green", true] };
function laneDot(lane) {
  const [mark, colour, filled] = Object.hasOwn(marks, lane.status) ? marks[lane.status] : ["○", "faint"];
  return `<span class="lane-dot ${esc(lane.status)}" title="${esc(lane.name)}" style="${filled ? "background" : "color"}:var(--${colour})">${mark}</span>`;
}
/** Does a running merge train hold this story's PR (its record's `prs`)? Then the story is merging, not waiting on the owner (#363) */
const heldByTrain = (item, state) => Boolean(item.link?.pr) && (state.checks || []).some((run) => run.kind === "train" && isRunning(run, state.now) && (run.prs || []).map(String).includes(String(item.link.pr)));
function usual(run, checks, now) {
  if (!run.branch) return null;
  const names = (one) => one.lanes.map((lane) => lane.name).sort().join("\0");
  const totals = checks.filter((one) => one.id !== run.id && one.branch === run.branch && !isRunning(one, now)
    && resultOf(one, now) === "passed" && one.lanes.every((lane) => ["green", "skipped"].includes(lane.status))
    && names(one) === names(run))
    .slice(0, 5).map((one) => one.seconds).sort((a, b) => a - b);
  if (totals.length < 2) return null;
  const i = Math.floor(totals.length / 2);
  const median = totals.length % 2 ? totals[i] : (totals[i - 1] + totals[i]) / 2;
  return median > 0 ? median : null; // no usual time: the row shows only its elapsed time
}
/** A run chip's title (#237): `<Stage label> · #<id> <title>`, the registry's label (an extension stage it waits in first) */
function chipTitle(item, state, registry) {
  if (!item) return "";
  const stage = waitingIn(item, registry.stages, state.kinds?.get(item.id)) || registry.stages.find((one) => one.id === item.stage);
  return ` title="${esc(`${stage?.label || item.stage} · #${item.id} ${item.title}`)}"`;
}
/** A Running now chip: the card's id pill, in the story's stage colours with its glyph */
function storyPill(id, state, registry) {
  if (!id) return "";
  const item = state.list.items.find((one) => one.id === Number(id));
  return `<a class="id-pill" href="/story/${Number(id)}"${chipTitle(item, state, registry)}${item ? ` style="color:var(--stage-${esc(item.stage)}-ink);background:var(--stage-${esc(item.stage)}-soft)"` : ""}>${item ? stageGlyph(item.stage) : ""}#${Number(id)}</a>`;
}
const STATUS = { passed: "✓ passed", failed: "✕ failed", stopped: "stopped" };
/** The Last runs pill: round, in the story's stage colours, with its glyph; an empty cell keeps the row's grid */
const runPill = (item, id, state, registry) => !id ? "<span></span>" : `<a class="run-pill" href="/story/${Number(id)}"${chipTitle(item, state, registry)}${item ? ` style="color:var(--stage-${esc(item.stage)}-ink);background:var(--stage-${esc(item.stage)}-soft)"` : ""}>${item ? stageGlyph(item.stage) : ""} #${Number(id)}</a>`;
function checkRow(run, state, registry) {
  const item = state.list.items.find((one) => one.id === run.story);
  const typical = usual(run, state.checks, state.now);
  const stopping = fs.existsSync(path.join(state.store.dir, "checks", `${run.id}.stop`));
  const log = `/runs/${run.id}#${encodeURIComponent(run.lanes.find((lane) => lane.status === "running")?.name || run.lanes[0]?.name || "")}`;
  return `<article class="run-row" data-check-running="${esc(run.id)}" data-name="${esc(nameOf(run))}" data-state="${stopping ? "stopping" : "running"}"><div class="row"><b>${esc(nameOf(run))}</b>${storyPill(run.story, state, registry)}<span class="muted ellipsis">${esc(item?.title)}</span><span>${elapsed(run.at, state.now)}</span>${typical == null ? "" : `<span class="faint">usual ${minutes(typical)}</span>`}<span class="grow"></span><a class="button" href="${esc(log)}"${stopping ? ' aria-disabled="true" tabindex="-1"' : ""}>Log</a>${run.pid ? `<button data-stop${stopping ? " disabled" : ""}>${stopping ? "Stopping…" : "Stop"}</button>` : ""}</div>`
    + `<div class="run-lanes">${run.lanes.map((lane) => `<span class="run-cell ${esc(lane.status)}">${esc(lane.name)} ${laneDot(lane)} ${lane.seconds == null ? "" : `${Math.floor(lane.seconds / 60)}:${String(Math.round(lane.seconds % 60)).padStart(2, "0")}`}</span>`).join("")}</div>${run.pid ? `<div data-stop-box hidden>Stop the check of ${esc(nameOf(run))}? Its result is lost. <button data-stop-send>Stop it</button><button data-stop-cancel>Keep running</button></div>` : ""}</article>`;
}
function agentRows(state, registry) {
  const agents = state.agents.map((agent) => `<article class="agent-row" data-agent="${esc(agent.role)}" style="--role:${roleColour(agent.role, state)}"><b>${esc(agent.role)}</b>${storyPill(agent.story, state, registry)}<span class="tool-line">${esc(agent.doing || agent.job)}</span><span class="faint">since ${elapsed(agent.since, state.now)}</span></article>`);
  for (const job of (state.jobs || []).filter((one) => one.state === "running")) {
    const item = state.list.items.find((one) => one.link?.branch === job.branch);
    agents.push(`<article class="agent-row" data-codex-job="${Number(job.id)}" data-agent="codex" style="--role:var(--text)"><b>codex</b>${storyPill(item?.id, state, registry)}<span class="tool-line">Codex job running</span></article>`);
  }
  return agents.join("");
}
function runningBlock(state, registry) {
  const running = state.checks.filter((run) => isRunning(run, state.now));
  const finished = state.checks.filter((run) => !isRunning(run, state.now));
  const last = finished[0];
  const rows = running.slice(0, 4).map((run) => checkRow(run, state, registry)).join("");
  const history = finished.slice(0, 5).map((run) => {
    const result = resultOf(run, state.now), item = state.list.items.find((one) => one.id === run.story);
    const recent = result === "failed" && state.now - Date.parse(run.at) - run.seconds * 1000 < 10 * 60000;
    return `<div class="last-run${recent ? " recent-failure" : ""}">${runPill(item, run.story, state, registry)}<span class="ellipsis">${esc(item?.title || nameOf(run))}</span><span class="check-dots">${run.lanes.map((lane) => laneDot(result === "stopped" && pendingLane(lane) ? { ...lane, status: "stopped" } : lane)).join("")}</span><span class="run-status ${result}">${STATUS[result]}</span><span class="muted">${minutes(run.seconds)}</span><span class="faint">${esc(ageOf(run.at, state.now))}</span><a class="button" href="/runs/${esc(run.id)}">Log</a></div>`;
  }).join("");
  return `<section class="running-strip" data-running-now><h2>Running now${running.length ? ` · ${running.length}` : ""}</h2><p class="chip-help">Chip colour = the story's stage</p>${rows || `<p class="muted">${last ? `Nothing running · last check ${esc(nameOf(last))} ${resultOf(last, state.now)} ${esc(ageOf(last.at, state.now))}` : "No checks yet"}</p>`}${running.length > 4 ? `<a href="/checks">+${running.length - 4} more</a>` : ""}${agentRows(state, registry)}<div class="row faint">Last runs<span class="grow"></span><a href="/runs">All runs →</a></div>${history || '<p class="empty">No runs yet</p>'}</section>`;
}
module.exports = { heldByTrain, alive, pendingLane, isRunning, resultOf, nameOf, laneDot, minutes, elapsed, usual, runningBlock, agentRows };
