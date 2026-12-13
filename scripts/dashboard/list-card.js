// The To-do list's card: the Board's card from before #483, kept byte for byte (docs/specs/dashboard-components.md,
// Decision 4: the other pages keep their look until #405 decides on them). The Board's card is board-card.js.
const { esc, briefOf, sinceAttrs } = require("./html");
const { codexOf } = require("./filters");
const legacy = require("./list-card-chips");
const { listCardSignals } = require("./list-card-signals");
const { elapsed } = require("./run-rows");
const { stepCount } = require("../story/steps");
const { partName } = require("./board-truth");
const { agentOf, stalled, peekBody, shot, beforeAfter } = require("./board-card");
const { shortTitle } = require("../story/text");

/** A Your look card's cover (labels under) or a Done card's small thumbnails (labels above) */
function cardShots(item, where) {
  const pairs = beforeAfter(item.pictures || []);
  if (!pairs.length) return "";
  if (where === "look") return `<span class="card-cover">${pairs.map(([one, label]) => `<span class="shot">${shot(one, label)}<small>${esc(label)}</small></span>`).join("")}</span>`;
  return `<span class="card-thumbs">${pairs.map(([one, label]) => `<span class="shot"><small>${esc(label)}</small>${shot(one, label)}</span>`).join("")}</span>`;
}
function kindChip(kind) {
  const name = kind === "other" ? "docs" : kind;
  if (!name) return "";
  const token = { feature: "kind-feature", docs: "kind-docs" }[name] || "kind-other";
  return legacy.kind(name[0].toUpperCase() + name.slice(1), token);
}
const chips = (item) => `${kindChip(item.kind)}${["tiny", "normal", "risky"].includes(item.route?.path) ? legacy.route(item.route.path) : ""}`;
const agentChip = (role, state) => (role ? legacy.agent(role, state) : "");
const badges = (item) => (item.milestone || item.tag ? legacy.badges(item) : "");
const nameOf = (item, context) => esc(partName(item, context.state.list.items) || shortTitle(item.title));
/** `☑ d/t` counted as the panel's Steps (stepCount), and `▣ n` pictures */
function counts(item) {
  const { done, total } = stepCount(item.steps), pictures = item.pictures?.length;
  return total || pictures ? `<span class="card-counts">${total ? `<span class="steps${done === total ? " green" : ""}">☑ ${done}/${total}</span>` : ""}${pictures ? `<span class="pic-count muted">▣ ${pictures}</span>` : ""}</span>` : "";
}
/** The segmented steps bar (7r C): one cell per counted step, done ones green */
function stepsBar(item) {
  const { done, total } = stepCount(item.steps);
  return total ? `<span class="segs" style="--n:${Math.min(total, 12)}">${Array.from({ length: Math.min(total, 12) }, (_, i) => `<i${i < done * Math.min(total, 12) / total ? ' class="d"' : ""}></i>`).join("")}</span>` : "";
}
const open = (item, warning, shape, kindClass) => `<a class="story story-card ${shape}${warning ? " stalled" : ""} ${kindClass}" data-story="${item.id}" href="/story/${item.id}" data-updated="${esc(item.updatedAt)}"${warning ? ` title="${warning}"` : ""}>`;

function drawListCard(item, context) {
  const { state } = context;
  const warning = stalled(item, context), details = String(item.details || "").trim();
  const kindClass = { feature: "k-feature", docs: "k-docs", other: "k-docs" }[item.kind] || "k-other";
  const signals = listCardSignals(item, context), peek = peekBody(item, { covered: item.stage === "look" });
  if (item.stage === "todo") {
    const { done, total } = stepCount(item.steps), pictures = item.pictures?.length;
    return `${open(item, warning, "next-row", kindClass)}<b class="card-title" title="${esc(item.title)}">${nameOf(item, context)}</b><span class="chips">${chips(item)}</span>${agentChip(agentOf(item, state), state)}${badges(item)}`
      + `${pictures ? `<span class="pic-count muted">▣ ${pictures}</span>` : ""}${total ? `<span class="mbar" title="${done} of ${total} steps"><i style="width:${Math.round(100 * done / total)}%"></i></span>` : ""}${signals.changed}${peek}</a>`;
  }
  const agent = state.agents.find((one) => one.story === item.id);
  return open(item, warning, "rich", kindClass)
    + `${item.stage === "look" ? cardShots(item, "look") : ""}`
    + `<span class="card-meta">${chips(item)}<span class="grow"></span>${signals.changed}</span>`
    + `<b class="card-title" title="${esc(item.title)}">${nameOf(item, context)}</b>${details ? `<span class="card-desc" data-card-desc title="${esc(details)}">${esc(details)}</span>` : ""}${badges(item)}${stepsBar(item)}`
    + `${item.size || counts(item) ? `<span class="card-line">${item.size ? `<span class="muted">${esc(item.size)}</span>` : ""}${counts(item)}</span>` : ""}`
    + `${signals.check}${item.resolution?.kind === "parked" ? `<span class="amber">Parked until ${esc(item.resolution.until)}</span>` : ""}${item.stage === "done" ? cardShots(item, "after-merge") : ""}`
    // the foot, the card's last row: the agent chip, the id, what the agent does and how long (#355)
    + `<span class="card-foot" data-card-foot>${agentChip(agentOf(item, state), state)}${signals.id}${codexOf(item, state) ? '<span class="codex-mark">· Codex</span>' : ""}`
    + `${agent ? `<span class="muted ellipsis">${esc(agent.doing ? briefOf(agent.doing) : agent.job)} · <span ${sinceAttrs(agent.since)}>${elapsed(agent.since, state.now)}</span></span>` : ""}</span>${peek}</a>`;
}

module.exports = { drawListCard };
