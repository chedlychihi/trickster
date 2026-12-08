// Card signals use the same context in lanes, Flat, After merge and On hold.
const { esc, shortTitle, briefOf, checkOf, sinceAttrs } = require("./html");
const { clip } = require("../story/text");
const { dot, idPill, prLink, chip } = require("./ui");
const { codexOf } = require("./filters");
const legacy = require("./list-card-chips");
const { roleTone, tagColour } = require("./roles");
const { laneDot, minutes, elapsed, heldByTrain } = require("./run-rows");
const { storyEstimate } = require("../story/estimates");
const kindMaps = new WeakMap(); // story id -> kind, once per list (a find per fact is quadratic)
const kindsOf = (state) => kindMaps.get(state.list) || kindMaps.set(state.list, new Map(state.list.items.map((one) => [one.id, one.kind]))).get(state.list);
const { stepCount, noTick } = require("../story/steps");
const { githubRepo } = require("./prs");
const { partName } = require("./board-truth");
function cardContext(state, { components = true } = {}) {
  const repo = githubRepo(state.root || require("node:path").dirname(state.store.dir));
  return { state, repo, components, estimates: new Map(), cards: new Map() };
}
function stalled(item, context) {
  if (["inbox", "todo", "done", "hold"].includes(item.stage)) return null;
  const { state, estimates } = context;
  if (state.now - Date.parse(item.touchedAt) > 24 * 3600000) return "No change for 24 h";
  if (!estimates.has(item.id)) estimates.set(item.id, storyEstimate(item, { facts: state.facts, clone: state.store.clone(), kindOf: (id) => kindsOf(state).get(id) || null }));
  const log = item.history || [];
  const start = log.slice(log.findLastIndex((entry) => entry.stage === "todo") + 1).find((entry) => !["inbox", "todo", "hold", "done"].includes(entry.stage));
  return start && state.now - Date.parse(start.at) > 1.5 * estimates.get(item.id).total * 60000 ? "Over its estimate" : null;
}
// Card pictures (dashboard-story-panel.md "Card pictures"): Before = the first, After = the last; never a file path
const pictureName = (file) => String(file || "").split(/[\\/]/).pop();
const shotSrc = (one) => `/api/pictures/${encodeURIComponent(pictureName(one?.path))}`;
const shot = (one, label, alt = label) => `<img src="${esc(shotSrc(one))}" alt="${esc(alt)}" loading="lazy">`;
const beforeAfter = (pictures) => (pictures.length > 1 ? [[pictures[0], "Before"], [pictures.at(-1), "After"]] : pictures.length ? [[pictures[0], "Before"]] : []);
/** A Your look card's cover (labels under) or an After merge card's small thumbnails (labels above) */
function cardShots(item, where) {
  const pairs = beforeAfter(item.pictures || []);
  if (!pairs.length) return "";
  if (where === "look") return `<span class="card-cover">${pairs.map(([one, label]) => `<span class="shot">${shot(one, label)}<small>${label}</small></span>`).join("")}</span>`;
  return `<span class="card-thumbs">${pairs.map(([one, label]) => `<span class="shot"><small>${label}</small>${shot(one, label)}</span>`).join("")}</span>`;
}
/** The kind as shown (`Feature`); the store keeps it lowercase */
const kindLabel = (kind) => esc(kind ? kind[0].toUpperCase() + kind.slice(1) : "");
/** The main story's short title for its chip: no letter prefix, cut at a colon or a parenthesis ("C. Workflow parity (v0.1.5: …)" → "Workflow parity") */
const shortLabel = (main) => shortTitle(String(main.title ?? "").replace(/^[A-Z]\.\s+/, "").replace(/\s+\(.*$/, ""));
/** The main story's short title for a story under one (#342; linked.js re-exports it), its full name in title; else "" */
function parentChip(item, items, list = false) {
  const main = require("./filters").mainOf(item, items);
  if (!main) return "";
  return list ? legacy.parent(main, shortLabel(main)) : chip({ text: shortLabel(main), title: main.title, data: { "data-main-label": "" } });
}
/** The role of the agent running on the story (the agents-status hook's list), "codex" for a running Codex job on its branch, else null */
function agentOf(item, state) {
  const agent = (state.agents || []).find((one) => one.story === item.id);
  if (agent) return agent.role;
  if (heldByTrain(item, state)) return "train";
  return (state.jobs || []).some((job) => job.state === "running" && job.branch && job.branch === item.link?.branch) ? "codex" : null;
}
const agentChip = (role, state, list = false) => (role ? list ? legacy.agent(role, state) : chip({ text: role, tone: roleTone(role, state), data: { "data-agent-chip": "" } }) : "");
/** The route chip (tiny, normal, risky) when the story has a route */
const routeChip = (item, list = false) => (["tiny", "normal", "risky"].includes(item.route?.path) ? list ? legacy.route(item.route.path) : chip({ text: item.route.path, tone: "muted", data: { "data-route-chip": "" } }) : "");
/** The main story chip, or the dashed "no main" chip of a story with none (#355) */
const mainChip = (item, items, list = false) => parentChip(item, items, list) || (list ? legacy.noMain : chip({ text: "no main", tone: "faint", data: { "data-main-label": "", "data-none": "" } }));
/** The card's labels in one row, in this order: main story (dropped inside its lane), kind, route (#355; the agent chip is in the foot) */
const chips = (item, context, flat, list = context.components === false) => `${flat ? mainChip(item, context.state.list.items, list) : ""}${kindChip(item.kind, list)}${routeChip(item, list)}`;
/** The card's name: "Part N · Name" for a part of a main story, else the short title (the full title goes in title) */
const nameOf = (item, context) => esc(partName(item, context.state.list.items) || shortTitle(item.title));
// The card's pieces
const badges = (item, list = false) => (list && (item.milestone || item.tag) ? legacy.badges(item) : item.milestone || item.tag ? `<span class="badges">${item.milestone ? chip({ text: item.milestone, tone: "accent" }) : ""}${item.tag ? chip({ text: item.tag, tone: tagColour(item.tag) }) : ""}</span>` : "");
/** `☑ d/t` counted as the panel's Steps (stepCount), and `▣ n` pictures */
function counts(item) {
  const { done, total } = stepCount(item.steps), pictures = item.pictures?.length;
  return total || pictures ? `<span class="card-counts">${total ? `<span class="steps${done === total ? " green" : ""}">☑ ${done}/${total}</span>` : ""}${pictures ? `<span class="pic-count muted">▣ ${pictures}</span>` : ""}</span>` : "";
}
/** A PR shows while the GitHub read lists it open; a merged one is gone from the list; an unknown read (null) hides nothing */
const prOpen = (pr, state) => !Array.isArray(state.prs) || state.prs.some((one) => String(one.number) === String(pr));
// Keep the pre-component export for callers using part 3's helper API.
const prPill = (pr, context, check = null) => prLink({ pr, repo: context.repo, check, now: context.state.now,
  ci: context.state.prs?.find((one) => String(one.number) === String(pr))?.ci });
/** The last check's lane dots and minutes, then the shared PR link (CI first, local fallback). */
function checkLine(item, context) {
  if (context.components === false) return require("./list-card-signals").listCardSignals(item, context).check;
  const { state } = context, check = checkOf(item, state);
  const pr = item.link?.pr;
  return `${check ? `<span class="check-dots">${check.lanes.map(laneDot).join("")} <span class="muted">${minutes(check.seconds)}</span></span>` : ""}${pr && prOpen(pr, state) ? prPill(pr, context, check) : ""}`;
}
/** The kind chip (docs/specs/board-redesign.md "Cards"): Feature accent, Docs its token (kind other shows as Docs), Fix, Chore and
 * an extension kind neutral (never red) */
function kindChip(kind, list = false) {
  const name = kind === "other" ? "docs" : kind;
  if (!name) return "";
  const token = { feature: "kind-feature", docs: "kind-docs" }[name] || "kind-other";
  const label = name[0].toUpperCase() + name.slice(1);
  return list ? legacy.kind(label, token) : chip({ text: label, tone: token });
}
/** The segmented steps bar (7r C): one cell per counted step, done ones green */
function stepsBar(item) {
  const { done, total } = stepCount(item.steps);
  return total ? `<span class="segs" style="--n:${Math.min(total, 12)}">${Array.from({ length: Math.min(total, 12) }, (_, i) => `<i${i < done * Math.min(total, 12) / total ? ' class="d"' : ""}></i>`).join("")}</span>` : "";
}
/** A Next row (40 px, docs/specs/board-redesign.md "Next rows"): the kind as the left edge (its chip kept for screen
 * readers), the title over the row's width, the main story's short label inline, then ▣ n and a 26 px steps bar */
/** The peek's body (docs/specs/board-redesign.md "Card peek"; board.css shows it on [data-peek]): the open steps, 4 at
 * most then "+N more", and the pictures (a Your look card has its cover already; others get thumbnails on open) */
function peekBody(item) {
  const open = (item.steps || []).filter((step) => !step.done && !noTick(step));
  const steps = open.slice(0, 4).map((step) => `<span class="peek-step" data-peek-step>${esc(clip(step.text))}</span>`).join("");
  const pictures = item.stage === "look" ? "" : (item.pictures || []).slice(-3).map((one, i, all) => `<span class="peek-shot" data-src="${esc(shotSrc(one))}" data-alt="${i === all.length - 1 ? "After" : "Before"}"></span>`).join(""); // board-peek.js makes the <img> on open: no cover outside Your look
  const body = `${steps}${open.length > 4 ? `<span class="muted">+${open.length - 4} more</span>` : ""}${pictures ? `<span class="peek-shots">${pictures}</span>` : ""}`;
  // Your look: the owner's two verbs (POST /api/story/<id>/look, board-actions.js; the page's same-origin fetch only)
  const verbs = item.stage === "look" ? `<span class="peek-verbs"><button type="button" class="you" data-look="ok" data-story-id="${item.id}">Look OK</button><button type="button" data-look="changes" data-story-id="${item.id}">Needs changes</button></span>` : "";
  return `<span class="peek-body" data-peek-body>${body || '<span class="muted">No open steps</span>'}${verbs}</span>`;
}
const signals = (item, context) => context.components === false ? require("./list-card-signals").listCardSignals(item, context)
  : { changed: `<span class="changed-dot" hidden>${dot({ status: "faint", title: "Changed since you last looked" })}</span>`, id: idPill({ id: item.id, stage: item.stage, shape: "round" }) };
function nextRow(item, context, { flat, needs, warning, kindClass }) {
  const { done, total } = stepCount(item.steps), pictures = item.pictures?.length;
  return `<a class="story story-card next-row${needs ? " needs-you" : ""}${warning ? " stalled" : ""} ${kindClass}" data-story="${item.id}" href="/story/${item.id}" data-updated="${esc(item.updatedAt)}"${warning ? ` title="${warning}"` : ""}>`
    + `<b class="card-title" title="${esc(item.title)}">${nameOf(item, context)}</b><span class="chips">${chips(item, context, flat)}</span>${agentChip(agentOf(item, context.state), context.state, context.components === false)}${badges(item, context.components === false)}${needs ? (context.components === false ? legacy.you : chip({ text: "you", tone: "you", data: { "data-you-badge": "" } })) : ""}`
    + `${pictures ? `<span class="pic-count muted">▣ ${pictures}</span>` : ""}${total ? `<span class="mbar" title="${done} of ${total} steps"><i style="width:${Math.round(100 * done / total)}%"></i></span>` : ""}${signals(item, context).changed}${peekBody(item)}</a>`;
}
/** A Merge card's state: "fix round" while an agent works on the story, else "waiting merge" (#355) */
const statePill = (item, state) => `<span class="state-pill ${agentOf(item, state) ? "fix" : "wait"}" data-state-pill>${heldByTrain(item, state) ? "merging" : agentOf(item, state) ? "fix round" : "waiting merge"}</span>`;
function drawCard(item, context, { flat = false, needs = false, merge = false } = {}) {
  const { state } = context;
  const title = item.title, warning = stalled(item, context), details = String(item.details || "").trim();
  const agent = state.agents.find((one) => one.story === item.id);
  const key = `${item.id}:${flat}:${needs}:${merge}`;
  if (context.cards.has(key)) return context.cards.get(key);
  const kindClass = { feature: "k-feature", docs: "k-docs", other: "k-docs" }[item.kind] || "k-other"; // the Next row's left edge (board.css)
  if (item.stage === "todo") { const row = nextRow(item, context, { flat, needs, warning, kindClass }); context.cards.set(key, row); return row; }
  // 7r C with 7r B's labels (final-board): the chips (agent, kind, main story, route), the cover on Your look, the title, the steps bar, the meta line
  const html = `<a class="story story-card rich${needs ? " needs-you" : ""}${warning ? " stalled" : ""} ${kindClass}" data-story="${item.id}" href="/story/${item.id}" data-updated="${esc(item.updatedAt)}"${warning ? ` title="${warning}"` : ""}>`
    + `${item.stage === "look" ? cardShots(item, "look") : ""}`
    + `<span class="card-meta">${chips(item, context, flat)}<span class="grow"></span>${needs ? (context.components === false ? legacy.you : chip({ text: "you", tone: "you", data: { "data-you-badge": "" } })) : ""}${signals(item, context).changed}</span>`
    + `<b class="card-title" title="${esc(title)}">${nameOf(item, context)}</b>${details ? `<span class="card-desc" data-card-desc title="${esc(details)}">${esc(details)}</span>` : ""}${badges(item, context.components === false)}${stepsBar(item)}`
    + `${item.size || counts(item) ? `<span class="card-line">${item.size ? `<span class="muted">${esc(item.size)}</span>` : ""}${counts(item)}</span>` : ""}`
    + `${merge ? `<span class="card-pr">${checkLine(item, context)}${statePill(item, state)}</span>` : checkLine(item, context)}${item.resolution?.kind === "parked" ? `<span class="amber">Parked until ${esc(item.resolution.until)}</span>` : ""}${item.stage === "done" ? cardShots(item, "after-merge") : ""}`
    // the foot, the card's last row: the agent chip, the id, what the agent does and how long (#355)
    + `<span class="card-foot" data-card-foot>${agentChip(agentOf(item, state), state, context.components === false)}${signals(item, context).id}${codexOf(item, state) ? '<span class="codex-mark">· Codex</span>' : ""}`
    + `${agent ? `<span class="muted ellipsis">${esc(agent.doing ? briefOf(agent.doing) : agent.job)} · <span ${sinceAttrs(agent.since)}>${elapsed(agent.since, state.now)}</span></span>` : ""}</span>${peekBody(item)}</a>`;
  context.cards.set(key, html);
  return html;
}
module.exports = { shortLabel, agentOf, cardContext, drawCard, prPill, stalled, kindLabel, kindChip, shot, pictureName, parentChip, badges, counts, checkLine };
