// The Board (spec "Screens": Board + Running now, story panel): the stories as cards in columns of the workflow's stages
// (Tests shares Spec's column, an extension stage gets its own right after its core stage's, Done shows the last week),
// what needs you on top, the pipeline and Running now strip; the story panel: one story whole with its lifecycle.
// The rules here are pure; every story text is escaped. Tests: test/phase6-dashboard.test.js.
const { esc, icon, day, plural, part } = require("./html");
const { stageColour, stageGlyph } = require("./stages");
const { stepper, pipeline, chips, stepGroups } = require("./lifecycle");
const { runningRows } = require("./running");
const { waitingIn } = require("./registry");
const { readHandoff } = require("../story/handoffs");
const { storyEstimate } = require("../story/estimates");
const { stageLabel } = require("../story/stages");

const LABELS = { todo: "Next", building: "Build", merge: "Merge" };
const WEEK = 7 * 24 * 3600000;
const COLUMN = { tests: "spec" }; // a test-writer at work shows in Spec

/** The column a story shows in: an extension stage it waits in, else its stage's (On hold: none) */
const columnOf = (item, stages, kinds) => waitingIn(item, stages, kinds.get(item.id))?.id || (item.stage === "hold" ? null : COLUMN[item.stage] || item.stage);

/** Pure: what needs you, oldest first: a story's needs text, else a story waiting for your look */
function needsYou(items) {
  return items.filter((item) => item.stage !== "done" && (item.needs || item.stage === "look"))
    .map((item) => ({ id: item.id, text: item.needs || `Your look: ${item.title}` }))
    .sort((a, b) => a.id - b.id);
}

/** A story's card */
function card(item) {
  const steps = item.steps.length ? `<span class="faint">${item.steps.filter((step) => step.done).length}/${item.steps.length}</span>` : "";
  const badges = [item.needs ? '<span class="badge you">needs you</span>' : "", item.agent ? `<span class="badge agent">${esc(item.agent)}</span>` : "",
    item.link?.pr ? `<span class="badge">${icon("pr", 12)} PR #${esc(item.link.pr)}</span>` : "", item.tag ? `<span class="badge">${esc(item.tag)}</span>` : ""].join("");
  return part(`card-${item.id}`, `<a class="story" data-story="${item.id}" href="/story/${item.id}"><span class="faint">#${item.id} · ${esc(item.kind)}</span> ${steps}<b>${esc(item.title)}</b><span class="badges">${badges}</span></a>`);
}

const needsBlock = (rows) => part("needs-you", rows.length ? `<section class="card needs" data-needs-you><h2>${icon("alert", 14)} Needs you (${rows.length})</h2><ul>${rows.map((row) => `<li><a href="/story/${row.id}">#${row.id}</a> ${esc(row.text)}</li>`).join("")}</ul></section>` : "");

const columnsOf = (registry) => registry.stages.filter((stage) => !["tests", "hold"].includes(stage.id)).map((stage) => ({ ...stage, label: LABELS[stage.id] || stage.label }));

function boardHead(state, registry) {
  const red = state.checks[0]?.lanes.filter((lane) => lane.status === "red") || [];
  return part("head", `<div class="head-line"><span data-head-line class="agents">${esc(`${plural(state.agents.length, "agent")} working · ${plural(0, "check")} running`)}</span>`
    + `${pipeline(state.list.items.filter((item) => item.stage !== "done"), { stages: columnsOf(registry), where: (item) => columnOf(item, registry.stages, state.kinds) })}${red.length ? `<a class="pill red" href="/checks">${plural(red.length, "lane")} red</a>` : ""}</div>`);
}

/** Draw cards once; a column's signature is its ordered membership, independent of card content. */
function boardParts(state, registry) {
  const { list, kinds, now } = state;
  const columns = columnsOf(registry);
  const items = list.items.filter((item) => item.stage !== "done" || now - (Date.parse(item.doneAt) || 0) < WEEK || columnOf(item, registry.stages, kinds) !== "done");
  const where = (item) => columnOf(item, registry.stages, kinds);
  const parts = Object.fromEntries(list.items.map((item) => [`card-${item.id}`, card(item)]));
  const members = {};
  for (const stage of [...columns, { id: "hold" }]) {
    const cards = items.filter((item) => where(item) === stage.id).sort((a, b) => (stage.id === "done" ? Date.parse(b.doneAt || 0) - Date.parse(a.doneAt || 0) : (a.order ?? a.id) - (b.order ?? b.id)));
    if (stage.id === "hold") cards.push(...list.items.filter((item) => item.stage === "hold"));
    const content = cards.map((item) => parts[`card-${item.id}`]).join("");
    parts[`col-${stage.id}`] = part(`col-${stage.id}`, stage.id === "hold"
      ? (cards.length ? `<section class="card" data-col-hold><h2>On hold (${cards.length})</h2>${content}</section>` : "")
      : `<section class="col" data-col="${esc(stage.id)}" style="--c:${stageColour(stage.id)}"><h2>${stageGlyph(stage.id)} ${esc(stage.label)} <span class="faint">${cards.length}</span></h2>${content}</section>`);
    members[`col-${stage.id}`] = cards.map((item) => item.id);
  }
  parts.head = boardHead(state, registry);
  parts["needs-you"] = needsBlock(needsYou(list.items));
  parts.running = part("running", `<section class="card strip"><h2>${icon("play", 14)} Running now</h2>${runningRows(state.agents, state)}</section>`);
  return { parts, members };
}

function boardPage(state, registry) {
  const { parts } = boardParts(state, registry);
  return `${parts.head}${parts["needs-you"]}${parts.running}<div class="board">${columnsOf(registry).map((stage) => parts[`col-${stage.id}`]).join("")}</div>${parts["col-hold"]}`;
}

/** The story panel's page for #id; null when there is no such story */
function storyPage(state, registry, id) {
  const item = state.list.items.find((one) => one.id === id);
  if (!item) return null;
  const waiting = waitingIn(item, registry.stages, state.kinds.get(item.id))?.id || null;
  const handoff = readHandoff(state.store.dir, item.id);
  const estimate = storyEstimate(item, { facts: state.facts, clone: state.store.clone(), kindOf: (n) => state.list.items.find((one) => one.id === n)?.kind || null });
  const log = (item.stageLog || []).map((entry) => `<li>${esc(day(entry.at))} · ${esc(stageLabel(entry.stage))} <span class="faint">(${esc(entry.by || "?")}${entry.why ? `: ${esc(entry.why)}` : ""})</span></li>`).join("");
  const tasks = (item.tasks || []).map((task) => `<li class="${task.done ? "done" : ""}">${task.done ? "✓" : "○"} ${esc(task.text)}</li>`).join("");
  return `<article class="panel" data-panel="${item.id}"><h2>#${item.id} ${esc(item.title)}</h2>${chips(item)}${stepper(item, { stages: registry.stages, waiting })}`
    + `${item.needs ? `<section class="card needs" data-needs-you><h3>Needs you</h3><p>${esc(item.needs)}</p></section>` : ""}`
    + `${item.details ? `<section class="card"><h3>Details</h3><pre>${esc(item.details)}</pre></section>` : ""}`
    + `<section class="card"><h3>Steps</h3>${stepGroups(item, registry.stages)}</section>${tasks ? `<section class="card"><h3>Tasks</h3><ul>${tasks}</ul></section>` : ""}`
    + `${handoff ? `<section class="card" data-handoff><h3>Hand-off</h3><p>${esc(handoff.status)} · ${esc(handoff.branch)} · tests ${esc(handoff.tests)} · ${esc(day(handoff.at))}</p></section>` : ""}`
    + `<section class="card"><h3>Estimate</h3><p>${esc(estimate.total)} min (${esc(estimate.low)}-${esc(estimate.high)})${estimate.few ? ' <span class="faint">few runs: defaults</span>' : ""}</p></section>`
    + `<section class="card" data-stage-log><h3>Stage log</h3><ul>${log}</ul></section>`
    + `<form class="row" data-stage-form="${item.id}" data-expect="${esc(item.updatedAt)}"><label>Move to <select name="stage">${registry.stages.filter((stage) => !stage.extension).map((stage) => `<option value="${esc(stage.id)}"${stage.id === item.stage ? " selected" : ""}>${esc(stage.label)}</option>`).join("")}</select></label><button>Move</button></form></article>`;
}

function storyPanel(state, registry, id) {
  const body = storyPage(state, registry, id);
  return body && part(`panel-${id}`, `<aside class="story-panel" data-story-panel="${id}" aria-label="Story #${id}"><a class="panel-close" href="/" data-panel-close>Close</a>${body}</aside>`);
}

module.exports = { boardPage, boardParts, boardHead, storyPage, storyPanel, needsYou, columnOf, card, needsBlock };
