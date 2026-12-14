// The Board's one story card (#483; docs/specs/dashboard-plan.md "Board (part 2)", target pictures/dashboard-plan-1.png):
// id pill and main story, title, description, sub-story bar, status chips and time. The rest is in the story panel;
// the in-place peek (board-peek.js) keeps steps, pictures and Your look's verbs. The To-do list draws list-card.js.
const { esc, icon, shortTitle, checkOf, ago, sinceAttrs } = require("./html");
const { clip } = require("../story/text");
const { dot, idPill, prLink, chip } = require("./ui");
const { mainOf } = require("./filters");
const { roleTone } = require("./roles");
const { heldByTrain, isRunning, resultOf } = require("./run-rows");
const { storyEstimate } = require("../story/estimates");
const kindMaps = new WeakMap(); // story id -> kind, once per list (a find per fact is quadratic)
const kindsOf = (state) => kindMaps.get(state.list) || kindMaps.set(state.list, new Map(state.list.items.map((one) => [one.id, one.kind]))).get(state.list);
const { noTick } = require("../story/steps");
const { childrenOf } = require("../story/links");
const { githubRepo } = require("./prs");
const { partName } = require("./board-truth");
const { shownOf, barOf, progressOf } = require("./sub-bar");
function cardContext(state) {
  const repo = githubRepo(state.root || require("node:path").dirname(state.store.dir));
  return { state, repo, estimates: new Map(), cards: new Map() };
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
// Story pictures (dashboard-story-panel.md "Card pictures", #892 value 10): the name comes from the label, one function for every place
const pictureName = (file) => String(file || "").split(/[\\/]/).pop();
const shotSrc = (one) => `/api/pictures/${encodeURIComponent(pictureName(one?.path))}`;
const shot = (one, label, alt = label) => `<img src="${esc(shotSrc(one))}" alt="${esc(alt)}" loading="lazy">`;
/** A picture's name: Before / After by its label's start (any case), Agreed by `: final`, another label as it is, no label by position (first Before, else After) */
function screenName(one, index) {
  const label = one?.label;
  if (!label) return index ? "After" : "Before";
  return /^before\b/i.test(label) ? "Before" : /^after\b/i.test(label) ? "After" : /: final$/i.test(label) ? "Agreed" : label;
}
/** [[picture, name]] for a card: the first Before and the newest After; a missing one: the first or the last picture stands in; one picture alone shows once */
function beforeAfter(pictures) {
  const named = pictures.map((one, at) => [one, screenName(one, at)]);
  const first = named.find(([, name]) => name === "Before") || named[0], last = named.findLast(([, name]) => name === "After") || named.at(-1);
  return !first ? [] : first === last ? [first] : [first, last];
}
/** The kind as shown in the panel (`Feature`); the store keeps it lowercase */
const kindLabel = (kind) => esc(kind ? kind[0].toUpperCase() + kind.slice(1) : "");
/** The main story's short title: no letter prefix, cut at a colon or a parenthesis ("C. Workflow parity (v0.1.5: …)" → "Workflow parity") */
const shortLabel = (main) => shortTitle(String(main.title ?? "").replace(/^[A-Z]\.\s+/, "").replace(/\s+\(.*$/, ""));
/** `#n Short title` of the main story above this one (#342; linked.js re-exports it), the full name in title; else "" */
function parentChip(item, items) {
  const main = mainOf(item, items);
  return main ? `<span data-main-label title="${esc(main.title)}">#${main.id} ${esc(shortLabel(main))}</span>` : "";
}
/** The role of the agent running on the story (the agents-status hook's list), "codex" for a running Codex job on its branch, else null */
function agentOf(item, state) {
  const agent = (state.agents || []).find((one) => one.story === item.id);
  if (agent) return agent.role;
  if (heldByTrain(item, state)) return "train";
  return (state.jobs || []).some((job) => job.state === "running" && job.branch && job.branch === item.link?.branch) ? "codex" : null;
}
/** A PR shows while the GitHub read lists it open; a merged one is gone from the list; an unknown read (null) hides nothing */
const prOpen = (pr, state) => !Array.isArray(state.prs) || state.prs.some((one) => String(one.number) === String(pr));
// Keep the pre-component export for callers using part 3's helper API.
const prPill = (pr, context, check = null, look = {}) => prLink({ pr, repo: context.repo, check, now: context.state.now,
  ci: context.state.prs?.find((one) => String(one.number) === String(pr))?.ci, ...look });
const CHECK_LOOKS = { running: ["amber", "clock"], passed: ["green", "check"], failed: ["red", "x"], stopped: ["muted", "stop"] };
/** The open PR's chip (its dot's rule: CI first, local check else), or without one the last local check's result */
function checkChip(item, context) {
  const { state } = context, check = checkOf(item, state), pr = item.link?.pr;
  const draft = state.prs?.find((one) => one.draft && (one.branch === item.link?.branch || String(one.number) === String(pr)));
  if (draft) return chip({ text: `draft PR #${draft.number}`, tone: "muted", icon: "pr" });
  if (pr && prOpen(pr, state)) return prPill(pr, context, check, { short: true, icon: true, sprite: true });
  if (!check) return "";
  const result = isRunning(check, state.now) ? "running" : resultOf(check, state.now);
  const [tone, icon] = CHECK_LOOKS[result];
  return chip({ sprite: true, text: `check ${result}`, tone, icon, data: { "data-check": result } });
}
const KIND_ICONS = { feature: "spark", fix: "wrench", docs: "file" };
/** A footer mark: the icon alone, its word as the title and the accessible name */
const mark = (hook, word, name, red) => `<span ${hook} data-icon="${name}" role="img"${red ? ' data-tone="red"' : ""} aria-label="${esc(word)}" title="${esc(word)}">${icon(name, 14, true)}</span>`;
/** The card's bottom: the agent and PR or check chips (a parked date), left out when none; then one line with the kind and
 * route icons, the changed mark (board-keys.js shows it) and the time */
function statusLine(item, context) {
  const { state } = context, role = agentOf(item, state), route = item.route?.path;
  const held = item.stage === "hold" && item.hold ? chip({ sprite: true, text: "On hold", tone: "amber", icon: "clock", title: item.hold.reason || "On hold", data: { "data-hold-chip": "" } }) : "";
  const chips = `${held}${role ? chip({ sprite: true, text: role, tone: roleTone(role, state), icon: "agent", title: role, data: { "data-agent-chip": "" } }) : ""}${checkChip(item, context)}`
    + `${item.resolution?.kind === "parked" ? chip({ sprite: true, text: `Parked until ${item.resolution.until}`, tone: "amber", icon: "clock" }) : ""}`;
  return `<span data-card-status>${chips ? `<span data-card-chips>${chips}</span>` : ""}<span data-card-foot>`
    + `${item.kind ? mark("data-kind-chip", item.kind, Object.hasOwn(KIND_ICONS, item.kind) ? KIND_ICONS[item.kind] : "dots") : ""}`
    + `${["tiny", "normal", "risky"].includes(route) ? mark("data-route-chip", route, route === "risky" ? "risk" : "route", route === "risky") : ""}`
    + `<span class="changed-dot" data-card-changed hidden>${dot({ status: "faint", title: "Changed since you last looked" })}</span>`
    + `<span data-card-time ${sinceAttrs(item.updatedAt, "ago")}>${ago(item.updatedAt, state.now)}</span></span></span>`;
}
const SEGMENTS = 12;
/** The Todo card's left edge takes its kind's colour (board.css) */
const kindClass = (kind) => ({ feature: "k-feature", docs: "k-docs", other: "k-docs" })[kind] || "k-other";
/** One segment per sub-story in its stage's colour, then done/total; counted as the panel's Sub-stories (linked.js) */
function subsBar(item, items) {
  const shown = shownOf(childrenOf(items, item.id).filter((one) => one.id !== item.id));
  if (!shown.length) return "";
  const { done, total } = progressOf(shown);
  return `<span data-card-subs title="${total} sub-stories">${barOf(shown.slice(0, SEGMENTS))}${total > SEGMENTS ? `<span>+${total - SEGMENTS} more</span>` : ""}<span>${done}/${total}</span></span>`;
}
/** The peek's body (docs/specs/board-redesign.md "Card peek"; board.css shows it on [data-peek]): the open steps, 4 at
 * most then "+N more", and the pictures as thumbnails on open (`covered`: the card draws them already) */
function peekBody(item, { covered = false } = {}) {
  const open = (item.steps || []).filter((step) => !step.done && !noTick(step));
  const steps = open.slice(0, 4).map((step) => `<span class="peek-step" data-peek-step>${esc(clip(step.text))}</span>`).join("");
  const pictures = covered ? "" : (item.pictures || []).map((one, at) => [one, at]).slice(-3).map(([one, at]) => `<span class="peek-shot" data-src="${esc(shotSrc(one))}" data-alt="${esc(screenName(one, at))}"></span>`).join(""); // board-peek.js makes the <img> on open
  const body = `${steps}${open.length > 4 ? `<span class="muted">+${open.length - 4} more</span>` : ""}${pictures ? `<span class="peek-shots">${pictures}</span>` : ""}`;
  // Your look: the owner's two verbs (POST /api/story/<id>/look, board-actions.js; the page's same-origin fetch only)
  const verbs = item.stage === "look" ? `<span class="peek-verbs"><button type="button" class="you" data-look="ok" data-story-id="${item.id}">Look OK</button><button type="button" data-look="changes" data-story-id="${item.id}">Needs changes</button></span>` : "";
  return `<span class="peek-body" data-peek-body>${body || '<span class="muted">No open steps</span>'}${verbs}</span>`;
}
/** `needs`: the story waits on the owner (its left edge) */
function drawCard(item, context, { needs = false } = {}) {
  const key = `${item.id}:${needs}`;
  if (context.cards.has(key)) return context.cards.get(key);
  const { items } = context.state.list, warning = stalled(item, context), details = String(item.details || "").trim();
  const html = `<a class="story story-card ${kindClass(item.kind)}${needs ? " needs-you" : ""}${warning ? " stalled" : ""}" data-story="${item.id}" href="/story/${item.id}" data-card data-updated="${esc(item.updatedAt)}"${warning ? ` title="${warning}"` : ""}>`
    + `<span data-card-top><button data-copy-id title="Copy">${idPill({ id: item.id, stage: item.stage, shape: "round", sprite: true })}</button>${parentChip(item, items)}</span>`
    + `<b class="card-title" title="${esc(item.title)}">${esc(partName(item, items) || item.title)}</b>`
    + `${details ? `<span class="card-desc" data-card-desc title="${esc(details)}">${esc(details)}</span>` : ""}`
    + `${subsBar(item, items)}${statusLine(item, context)}${peekBody(item)}</a>`;
  context.cards.set(key, html);
  return html;
}
module.exports = { shortLabel, agentOf, cardContext, drawCard, prPill, stalled, kindLabel, shot, beforeAfter, screenName, pictureName, parentChip, peekBody };
