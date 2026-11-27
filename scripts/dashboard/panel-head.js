// The story panel's top (docs/specs/dashboard-part4.md "Head and title", "Chips", "Stepper", "Next line and Answer
// box"): the sticky head (id pill, kind and size, Edit, Copy link, Esc), the title, the chips, the stepper, the Next
// line and the Answer box. Pure; every text escaped. Tests: test/dashboard-part4.test.js.
const { esc, icon } = require("./html");
const { stageGlyph } = require("./stages");
const { stepper } = require("./lifecycle");
const { roleColour } = require("./roles");
const { stalled, kindLabel } = require("./board-card");
const { isRunning } = require("./run-rows");
const { HINTS } = require("./lanes");
const { dayLabel } = require("./after-merge");
const { checkOf } = require("./panel-handoff");
const { linked } = require("./panel-log");

function head(item) {
  const s = esc(item.stage);
  return `<div class="panel-head"><span class="id-pill" style="color:var(--stage-${s}-ink);background:var(--stage-${s}-soft)">${stageGlyph(item.stage)} #${item.id}</span>`
    + `<span class="muted">${kindLabel(item.kind)}${item.size ? ` · ${esc(item.size)}` : ""}</span><span class="grow"></span>`
    + `<button type="button" data-story-edit>Edit ${icon("pencil", 14)}</button><button type="button" data-copy-link>Copy link ${icon("copy", 14)}</button><a class="button panel-close" href="/" data-panel-close aria-label="Close">Esc</a></div>`;
}

const agentOf = (item, state) => state.agents.find((one) => one.story === item.id) || null;

function chipRow(item, ctx) {
  const { state, estimate, repo } = ctx;
  const out = [`<span class="pchip" title="Estimate ${esc(estimate.low)}-${esc(estimate.high)} min${estimate.few ? "; few runs: defaults" : ""}">~${esc(estimate.total)} min</span>`];
  if (item.link?.branch) out.push(`<span class="pchip mono">${esc(item.link.branch)}</span>`);
  if (item.link?.pr) {
    const check = checkOf(item, state);
    const colour = !check ? "faint" : isRunning(check, state.now) ? "amber" : check.red || check.lanes.some((lane) => lane.status === "red") ? "red" : "green";
    const dot = `<i style="color:var(--${colour})">●</i> PR #${esc(item.link.pr)}`;
    out.push(repo ? `<a class="pchip" href="${esc(`https://github.com/${repo}/pull/${encodeURIComponent(item.link.pr)}`)}">${dot}</a>` : `<span class="pchip">${dot}</span>`);
  }
  if (item.milestone) out.push(`<span class="pchip milestone">${esc(item.milestone)}</span>`);
  if (item.tag) out.push(`<span class="pchip">${esc(item.tag)}</span>`);
  const agent = agentOf(item, state), role = agent?.role || item.agent;
  if (role) out.push(`<span class="pchip"><i class="avatar-dot" style="background:${roleColour(role, state)}"></i>${esc(role)}${agent?.doing ? ` · ${esc(agent.doing)}` : ""}</span>`);
  const main = state.list.items.find((one) => one.id === item.parent);
  if (main) out.push(`<a class="pchip sub" href="/story/${main.id}">Sub-story of #${main.id} ${esc(main.title)}</a>`);
  const warning = stalled(item, ctx.cardContext);
  if (warning) out.push(`<span class="stall-chip amber">${esc(warning)}</span>`);
  return `<div class="pchips">${out.join("")}</div>`;
}

/** The trail of a Done story, part 3's words */
function doneTrail(item) {
  const r = item.resolution;
  const pr = r?.pr || item.link?.pr;
  if (r?.kind === "moved") return ` · moved to #${Number(r.to)}`;
  if (r?.kind === "duplicate") return ` · duplicate of #${Number(r.to)}`;
  if (r?.kind === "wont-do") return ` · won't do: ${esc(r.reason)}`;
  return pr ? ` · in PR #${esc(pr)}` : "";
}

/** Never empty: you, an agent, the stage's hint, or Done with its trail */
function nextLine(item, state) {
  let text;
  if (item.stage === "done") text = `Done ${esc(dayLabel(item.doneAt || item.updatedAt))}${doneTrail(item)}`;
  else if (item.needs) text = `Next: you · ${esc(String(item.needs).split("\n")[0])}`;
  else {
    const agent = agentOf(item, state);
    const hint = state.config.dashboard?.stageHints?.[item.stage] || HINTS[item.stage] || "";
    text = agent ? `Next: ${esc(agent.role)}${agent.doing ? ` · ${esc(agent.doing)}` : ""}` : `Next: ${esc(hint || item.stage)}`;
  }
  return `<p class="next" data-panel-next>${text}</p>`;
}

function answerBox(item) {
  if (!item.needs) return "";
  return `<div class="asking" data-asking><p class="asking-q">${linked(item.needs)}</p><label>Your answer<textarea name="text" rows="4" placeholder="Your answer" maxlength="2000"></textarea></label>`
    + '<button type="button" class="send-answer wide">Send answer <kbd>Ctrl Enter</kbd></button></div>';
}

function panelTop(item, ctx) {
  const { state, registry, waiting } = ctx;
  return `${head(item)}<h2 class="ptitle">${esc(item.title)}${item.changedByYou ? ' <span class="you-changed">changed by you</span>' : ""}</h2>`
    + `${chipRow(item, ctx)}${stepper(item, { stages: registry.stages, waiting })}${nextLine(item, state)}${answerBox(item)}`;
}

module.exports = { panelTop, head, chipRow, nextLine, answerBox, doneTrail };
