// The Board's in-process status overview (#873): one live part, using the same model as story status.
const { esc, icon, part, day } = require("./html");
const { fold, section, idPill } = require("./ui");
const { listReports } = require("./reports");

const kept = new Map(); // dir -> { sig, at, model }: the story model costs ~0.5 s, kept while the state files are unchanged
const KEEP_MS = 60000;
function modelOf(store) {
  const sig = require("./state-cache").signature(store.root, store.dir), old = kept.get(store.dir);
  if (old && old.sig === sig && Date.now() - old.at < KEEP_MS) return old.model;
  const { model } = require("../story/cli-status").build(store, { modelOnly: true });
  kept.set(store.dir, { sig, at: Date.now(), model });
  return model;
}

// The one needs list holds every kind the Board counted (#890), one row a story as the pill counts: the model's rows, plus a merge
// or look row for each story the Board's needs list names (a merge row for an open PR) that the model has no row for; a story
// a running merge train holds is not waiting. Proposals rows stay (the Status band's own).
function withBoardNeeds(rows, state) {
  const { needsYou } = require("./board"), { heldByTrain } = require("./run-rows");
  const held = (id) => heldByTrain(state.list.items.find((item) => item.id === id) || {}, state), seen = new Set();
  const kept = rows.filter((row) => !held(row.story) && (seen.add(row.story), true)); // the model's own rows stay, even two of one story
  const extra = needsYou(state.list.items, state.prs, state).filter((row) => !seen.has(row.id) && ["look", "merge"].includes(row.kind))
    .map((row) => ({ text: `#${row.id} (${row.text})`, story: row.id, source: row.kind }));
  return [...kept, ...extra];
}

function statusData(state) {
  const { goal, tracks, needs: modelNeeds, states } = modelOf(state.store);
  const needs = withBoardNeeds(modelNeeds, state);
  const facts = require("../story/tracks").localFacts(state.store);
  const next = require("../story/planner").rankPath(state.list, { facts, store: state.store, config: state.config, ...require("../story/planner").knobsOf(state) }).path.slice(0, 3);
  return { plan: goal, tracks, next, needs, states };
}

const planKept = new Map(); // dir -> { sig, plan }: the model costs ~0.5 s; the story, fact and agent files decide, never the checks folder (#947 value 6)
/** `plan` of /api/state: { tracks: [{ id, name, direction, done, all }], done, all } */
function planData(state) {
  const dir = state.store.dir, sig = require("./state-cache").filesSignature(dir), old = planKept.get(dir);
  if (old?.sig === sig) return old.plan;
  const { goal, tracks } = require("../story/cli-status").build(state.store, { modelOnly: true }).model;
  const plan = { tracks: tracks.map((track) => { const rows = [...track.rows, ...(track.later || [])], merged = track.merged?.length || 0;
    return { id: track.id, name: track.name, direction: track.direction, done: merged + rows.filter((row) => /merged|ended/.test(row.state.id)).length, all: merged + rows.length }; }),
  done: goal.steps.filter((step) => step.done).length, all: goal.steps.length };
  planKept.set(dir, { sig, plan });
  return plan;
}

const empty = (text) => `<p class="status-empty muted" data-empty>${esc(text)}</p>`;
const pill = (id) => id == null ? "" : idPill({ id, href: `/story/${Number(id)}`, shape: "tag" });
const tone = (id) => /merged|ended/.test(id) ? "merged" : /tests/.test(id) ? "tests" : id === "parked" ? "parked" : /building|progress|review|shipped|check|approved|merge|look/.test(id) ? "working" : "filed";
// A chip shows the short stage word ("parked", "shipped"); the full state text stays in its title
const shortWord = (state) => String(state?.text || "filed").split(/[,:;]/)[0].trim() || "filed";
const stateChip = (state) => `<span class="status-state" data-tone="${tone(state?.id || "")}" title="${esc(state?.text)}"><i></i>${esc(shortWord(state))}</span>`;
// NEXT's right side as the Board and In flight say it: "PR 405 · review", "builder working", "tests written"
function nextState(state, item) {
  const text = String(state?.text || item?.stage || ""), agent = /, ([^,]+ working)$/.exec(text)?.[1];
  const word = state?.id === "building" && agent ? agent : shortWord({ text });
  return item?.link?.pr && !/PR/.test(word) ? `PR ${item.link.pr} · ${word}` : word;
}
function bar(states, count = states.length) {
  const total = Math.max(1, count);
  return `<span class="status-progress" aria-label="${esc(states.filter((id) => tone(id) === "merged").length)} of ${esc(count)} done">${Array.from({ length: total }, (_, at) => `<i data-tone="${tone(states[at] || "filed")}"></i>`).join("")}</span>`;
}
const block = (name, title, count, body, actions = "") => section({ title, count, actions, body, data: { [`data-status-${name}`]: "" } });

function planHtml(plan, state) {
  const steps = plan.steps || [];
  return block("plan", "Plan", `${plan.left} left of ${steps.length}`,
    `<h3>${esc(plan.title || "No plan yet")}</h3>${state.list.batch?.goal ? `<p class="status-direction muted">${esc(state.list.batch.goal)}</p>` : ""}`
    + bar(steps.map((step) => step.done ? "merged" : step.state?.id), steps.length)
    + (steps.filter((step) => !step.done).map((step) => `<div class="status-step">${pill(step.story)}<span class="ellipsis" title="${esc(step.text)}">${esc(step.story ? step.text.replace(/^#\d+ \((.*)\)$/, "$1") : step.text)}</span>${stateChip(step.state)}</div>`).join("") || empty(steps.length ? "All plan steps are done." : "Choose a plan to see its steps.")));
}

function tracksHtml(tracks, reports) {
  const legend = `<span class="status-legend">${["merged", "working", "tests", "parked", "filed"].map((id) => stateChip({ id, text: id })).join("")}</span>`;
  return block("tracks", "Tracks", tracks.length, !tracks.length ? empty("No tracks yet.") : `<div class="status-track-list">${tracks.map((track) => {
    const rows = [...track.rows, ...(track.later || [])], merged = track.merged?.length || 0;
    const states = [...Array(merged).fill("merged"), ...rows.map((row) => row.state.id)];
    const done = states.filter((id) => tone(id) === "merged").length;
    const files = reports.flatMap((group) => group.files.map((file) => ({ ...file, group: group.id })))
      .filter((file) => rows.some((row) => file.name.startsWith(`${row.id}-`))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const report = files[0];
    const health = report ? `<button type="button" class="status-health" data-report-open data-report-group="${esc(report.group)}" data-report-name="${esc(report.name)}" title="${esc(report.name)} · ${esc(day(report.at))}">${icon("file", 12)}</button>` : "";
    const open = rows.filter((row) => tone(row.state.id) !== "merged"), more = open.length - 2; // one row per track: two chips, then +n
    return `<div class="status-track" data-status-track="${esc(track.id)}"><span class="status-track-name"><b class="ellipsis" title="${esc(track.direction)}">${esc(track.name)}</b>${health}</span>${bar(states)}<span class="muted">${done}/${states.length}</span>`
      + `<span class="status-chips">${open.slice(0, 2).map((row) => `<span class="status-story">${pill(row.id)}${stateChip(row.state)}</span>`).join("") || `<span class="muted">Nothing open</span>`}${more > 0 ? `<span class="muted status-more">+${more}</span>` : ""}</span></div>`;
  }).join("")}</div>`, legend);
}

function nextHtml(next, state, states = {}) {
  return block("next", "Next", next.length, next.map((entry, at) => {
    const item = state.list.items.find((one) => one.id === entry.id);
    return `<div class="status-next" data-status-next-row><span class="muted">${at + 1}</span>${pill(entry.id)}<span class="ellipsis" title="${esc(entry.title)}">${esc(entry.title)}</span><span class="muted">${esc(nextState(states[entry.id], item))}</span></div>`;
  }).join("") || empty("Nothing queued."));
}

function needsHtml(needs) {
  return block("needs", "Needs you", needs.length, needs.map((need) => {
    const proposals = need.source === "proposals" ? /\d+ proposals?$/.exec(need.text)?.[0] : "";
    let title = need.text;
    if (proposals) title = title.replace(/:\s*\d+ proposals?$/, "");
    title = /^#\d+\s*\((.*)\)$/.exec(title)?.[1] ?? title.replace(/^#\d+\s*/, ""); // the status text writes "#id (title)": the row has its own id pill
    return `<div class="status-need" data-status-need>${pill(need.story)}<span class="ellipsis" title="${esc(need.text)}">${esc(title)}</span>${proposals ? `<span class="muted">${esc(proposals)}</span>` : ""}</div>`;
  }).join("") || empty("Nothing needs you."));
}

function reportsHtml(groups, now) {
  const time = (at) => day(at).slice(0, 5) === day(now).slice(0, 5) ? day(at).slice(-5) : day(at).slice(0, 5);
  return block("reports", "Reports", groups.reduce((n, group) => n + group.files.length, 0), groups.map((group) => `<div class="status-report-group"><p class="muted">${esc(group.label)}</p>${group.files.map((file) => `<button type="button" data-report-open data-report-group="${esc(group.id)}" data-report-name="${esc(file.name)}">${icon("file", 14)}<span class="ellipsis">${esc(file.name)}</span><time class="muted" datetime="${esc(file.at)}" title="${esc(day(file.at))}">${esc(time(file.at))}</time></button>`).join("")}</div>`).join("") || empty("No reports yet."));
}

function statusHtml(state) {
  let summary = `<b data-band-label>Status</b> <span class="muted">Status unavailable</span>`, body;
  try {
    const { plan, tracks, next, needs, states } = statusData(state);
    const reports = listReports(state.root, state.config);
    const newest = reports.flatMap((group) => group.files).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
    const done = plan.steps.filter((step) => step.done).length;
    const segments = Array.from({ length: 10 }, (_, at) => at < Math.round(10 * done / (plan.steps.length || 1)) ? "merged" : "filed");
    summary = `<b data-band-label>Status</b> <span class="muted">Plan <strong>${esc(plan.title || "No plan yet")}</strong></span> ${bar(segments)} <span class="muted">· ${esc(plan.left)} left ·</span> <b class="status-you">${esc(needs.length)} need you</b>`
      + (newest ? `<span class="status-newest muted">newest report ${esc(day(newest.at).slice(-5))}</span>` : "");
    body = `<div class="status-columns">${planHtml(plan, state)}<div class="status-middle">${tracksHtml(tracks, reports)}${nextHtml(next, state, states)}</div>${needsHtml(needs)}${reportsHtml(reports, state.now)}</div>`;
  } catch (error) {
    body = `<p class="status-empty" data-status-error role="status">Could not read status: ${esc(error.message || "unavailable")}</p>`;
  }
  return section({ look: "box", data: { "data-status-box": "", "data-band-box": "" }, body: fold({ summary, body, data: { "data-status-band": "", "data-fold-key": "status" } }) });
}

const statusPart = (state) => part("status", statusHtml(state));
module.exports = { planData, modelOf, withBoardNeeds, statusData, statusHtml, statusPart, tracksHtml, nextHtml, needsHtml };
