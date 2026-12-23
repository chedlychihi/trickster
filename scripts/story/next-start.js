// What starts next above the line, why the others do not, and what is said when the line is reached (#1191 values 4, 7).
// Pure but for the reads of specs, job cards and switches. Test: test/story/next-start.test.js.
const { aboveLine, countOf, sorted } = require("./one-list");
const { needsSpec } = require("./needs-you");
const { extensionKinds } = require("./stages");
const { clashesOf, shortName, mergedOf } = require("./planner");
const { storyEstimate } = require("./estimates");
const { theme } = require("./mains");
const { oneLine } = require("./text");
const titleOf = (item) => oneLine(shortName(item.title));

const WAITING = ["todo", "spec"];
const RUNNING = ["spec", "tests", "building", "checks", "look", "merge"];

/** → { next: item | null, blocked: [{ item, reason }], reached: "the Line reached text" | "" } */
function startsOf(list, { store, config = store.config, facts = list.facts || [], clone = store.clone(), unattended = false, now = store.now() } = {}) {
  if (!list.line) return { next: null, blocked: [], reached: "" };
  const mains = require("./mains"), extra = extensionKinds(config);
  const open = list.items.filter((item) => item.stage !== "done" && !item.inbox);
  const merged = new Set(mergedOf(list, facts, clone).map((one) => one.id));
  const above = aboveLine(list).filter((item) => item.stage !== "done" && !merged.has(item.id) && !theme(item));
  const running = open.filter((item) => item.stage !== "hold" && (item.agent || RUNNING.includes(item.stage) && !(item.stage === "spec" && !item.agent)));
  const specs = require("./specs").specSources(store, open);
  const busy = new Set(running.map((item) => item.id));
  // the places are the clone's: its main checkout's config, also when asked from a worktree
  const main = require("../lib/main-checkout").mainCheckout(store.root) || store.root;
  const { cap } = mains.storyCap(require("../lib/config").loadConfig(main) || config, main);
  const full = mains.inFlight(list).length >= cap;
  const waitsOf = (item) => [...new Set([...(item.after || []).map((one) => one.id), ...(specs?.get(item.id)?.depends || [])])]
    .filter((id) => id !== undefined && id !== item.id && open.some((one) => one.id === id && !merged.has(id)));
  const clashOf = (item) => clashesOf([{ id: item.id }, ...[...busy].filter((id) => id !== item.id).map((id) => ({ id }))], specs || new Map(),
    { version: config.version ?? 0, shared: config.planner?.sharedFiles || [] }).find((clash) => clash.a === item.id || clash.b === item.id);
  const why = (item) => {
    if (item.hold || item.stage === "hold") return `on hold: ${oneLine(item.hold?.reason || "held")}`;
    const waits = waitsOf(item);
    if (waits.length) return `waits for ${waits.map((id) => `#${id}`).join(", ")}`;
    if (needsSpec(item, extra)) return "no agreed spec";
    const clash = clashOf(item);
    if (clash) return `shares ${oneLine(clash.files[0] || `config FORMAT ${clash.format}`)} with #${clash.a === item.id ? clash.b : clash.a}`;
    if (full) return "all places taken";
    if (unattended && item.route?.path === "risky") return "risky route";
    return unattended && item.needs ? "needs you" : null;
  };
  let next = null;
  const blocked = [];
  for (const item of above.filter((one) => !busy.has(one.id) && ([...WAITING, "hold"].includes(one.stage)))) {
    const reason = why(item);
    if (reason) blocked.push({ item, reason });
    else next ??= item;
  }
  return { next, blocked, reached: reachedText(list, { store, config, facts, clone, unattended, now, above, next, extra, merged }) };
}

function reachedText(list, { store, config, facts, clone, unattended, now, above, next, extra, merged }) {
  const running = above.some((item) => item.agent || (RUNNING.includes(item.stage) && item.stage !== "spec"));
  if (unattended ? next || running : above.length) return "";
  const named = (item) => `#${item.id} (${titleOf(item)})`;
  // #1192 value 6: every open workflow gap is named, before the stories
  const open = list.items.filter((item) => item.gap && !item.resolution && item.stage !== "done");
  const gaps = open.length ? ` Open workflow gaps: ${open.map(named).join(", ")}.` : "";
  const rest = sorted(list).filter((item) => item.stage !== "done" && !merged.has(item.id) && !theme(item));
  if (unattended) {
    const specs = rest.filter((item) => needsSpec(item, extra)).slice(0, 3);
    return `Line reached: no new build.${gaps}${specs.length ? ` Write the specs of ${specs.map(named).join(", ")}` : ""}`;
  }
  const count = countOf(list, facts);
  const ctx = { store, facts, now, clone, kindOf: (id) => list.items.find((item) => item.id === id)?.kind || null, config };
  const five = rest.slice(0, 5).map((item) => `${named(item)} ${storyEstimate(item, ctx).total} min`);
  return `Line reached: ${count.done} of ${count.all} done.${gaps}${five.length ? ` Next in the list: ${five.join(", ")}` : ""}`;
}

/** Night run on, or Away: nobody is there to pick the next stretch */
const unattendedOf = (store) => Boolean(require("../lib/switches").nightOn(store.root)) || require("../lib/workflow-mode").currentMode(store.root, store.config) === "Away";

/** The lines of the terminal: what starts, why the others above the line do not, and the line reached */
function lines(list, store) {
  if (!list.line) return [];
  const { next, blocked, reached } = startsOf(list, { store, unattended: unattendedOf(store) });
  return [...(next ? [`next: #${next.id} ${titleOf(next)}`] : []), ...blocked.map(({ item, reason }) => `  #${item.id} (${titleOf(item)}): ${reason}`), ...(reached ? [reached] : [])];
}

module.exports = { startsOf, lines, unattendedOf };
