// The story panel's top (docs/specs/dashboard-part4.md "Head and title", "Chips", "Stepper", "Next line and Answer
// box"): the sticky head (id pill, kind and size, Edit, Copy link, Esc), the title, the chips, the stepper, the Next
// line and the Answer box. Pure; every text escaped. Tests: test/dashboard-part4.test.js.
const { esc, icon } = require("./html");
const { idPill, prLink, chip, inlineForm } = require("./ui");
const { stepper } = require("./lifecycle");
const { roleTone, tagColour } = require("./roles");
const { stalled, kindLabel } = require("./board-card");
const { HINTS } = require("./board-cols");
const { dayLabel, checkOf } = require("./html");
const { linked } = require("./panel-log");
const { triageBar } = require("./inbox");

function head(item) {
  return `<div class="panel-head">${idPill({ id: item.id, stage: item.stage, shape: "round" })}`
    + `<span class="muted">${kindLabel(item.kind)}${item.size ? ` · ${esc(item.size)}` : ""}</span><span class="grow"></span>`
    + `<button type="button" data-story-edit>Edit ${icon("pencil", 14)}</button><button type="button" data-copy-link>Copy link ${icon("copy", 14)}</button><a class="button panel-close" href="/" data-panel-close aria-label="Close">Esc</a></div>`;
}

const agentOf = (item, state) => state.agents.find((one) => one.story === item.id) || null;

function chipRow(item, ctx) {
  const { state, estimate, repo } = ctx;
  const out = [chip({ text: `~${estimate.total} min`, title: `Estimate ${estimate.low}-${estimate.high} min${estimate.few ? "; few runs: defaults" : ""}` })];
  if (item.link?.branch) out.push(chip({ text: item.link.branch, tone: "accent" }));
  if (item.link?.pr) {
    const check = checkOf(item, state);
    const pr = item.link.pr, ci = state.prs?.find((one) => String(one.number) === String(pr))?.ci;
    out.push(prLink({ pr, repo, ci, check, now: state.now }));
  }
  if (item.milestone) out.push(chip({ text: item.milestone, tone: "accent" }));
  if (item.tag) out.push(chip({ text: item.tag, tone: tagColour(item.tag) }));
  const agent = agentOf(item, state), role = agent?.role || item.agent;
  if (role) out.push(chip({ text: `${role}${agent?.doing ? ` · ${agent.doing}` : ""}`, tone: roleTone(role, state) }));
  const main = state.list.items.find((one) => one.id === item.parent);
  if (main) out.push(chip({ text: `Sub-story of #${main.id} ${main.title}`, tone: "accent", href: `/story/${main.id}` }));
  const warning = stalled(item, ctx.cardContext);
  if (warning) out.push(chip({ text: warning, tone: "amber" }));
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
  return `<div class="asking" data-asking><p class="asking-q"><b>Needs your answer</b>${linked(item.needs)}</p>${inlineForm({ hint: "Ctrl Enter", submit: { label: "Send answer" },
    fields: [{ label: "Your answer", hideLabel: true, name: "text", type: "textarea", rows: 2, placeholder: "Your answer", maxlength: 2000 }] })}</div>`;
}

function panelTop(item, ctx) {
  const { state, registry, waiting } = ctx;
  return `${head(item)}<h2 class="ptitle">${esc(item.title)}${item.changedByYou ? ' <span class="you-changed">changed by you</span>' : ""}</h2>`
    + `${chipRow(item, ctx)}${stepper(item, { stages: registry.stages, waiting })}${nextLine(item, state)}${triageBar(item, state)}${answerBox(item)}`;
}

module.exports = { panelTop, head, chipRow, nextLine, answerBox, doneTrail };
