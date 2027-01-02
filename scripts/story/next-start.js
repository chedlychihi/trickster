// What starts next above the line, why the others do not, and what is said when the line is reached (#1191 values 4, 7).
// Pure but for the reads of specs, job cards and switches. Test: test/story/next-start.test.js.
const { aboveLine, countOf, sorted } = require("./one-list");
const { needsSpec } = require("./needs-you");
const { extensionKinds } = require("./stages");
const { clashesOf, shortName, mergedOf } = require("./planner");
const { storyEstimate } = require("./estimates");
const { oneLine } = require("./text");
const titleOf = (item) => oneLine(shortName(item.title));

const WAITING = ["todo", "spec"];
const RUNNING = ["spec", "tests", "building", "checks", "look", "merge"];

/** → { next: item | null, turn: item | null (#1492: its question rounds are due), blocked: [{ item, reason }], reached: "the Line reached or nearly reached text" | "" } */
function startsOf(list, { store, config = store.config, facts = list.facts || [], clone = store.clone(), unattended = false, now = store.now(), ready = null } = {}) {
  if (!list.line && !ready) return { next: null, turn: null, picks: [], blocked: [], reached: "" }; // `ready`: the ids whose card waits for a builder (#1256 value 8)
  const mains = require("./one-list"), extra = extensionKinds(config);
  const open = list.items.filter((item) => item.stage !== "done" && !item.inbox);
  const merged = new Set(mergedOf(list, facts, clone).map((one) => one.id));
  const above = aboveLine(list).filter((item) => item.stage !== "done" && !merged.has(item.id));
  const running = open.filter((item) => item.stage !== "hold" && (item.agent || RUNNING.includes(item.stage) && !(item.stage === "spec" && !item.agent)));
  const specs = require("./specs").specSources(store, open);
  const busy = new Set(running.filter((item) => item.agent || !ready?.has(item.id)).map((item) => item.id));
  // the places are the clone's: its main checkout's config, also when asked from a worktree
  const main = require("../lib/main-checkout").mainCheckout(store.root) || store.root;
  const { cap } = mains.storyCap(require("../lib/config").loadConfig(main) || config, main);
  const full = mains.inFlight(list).length >= cap;
  const waitsOf = (item) => [...new Set([...(item.after || []).map((one) => one.id), ...(specs?.get(item.id)?.depends || [])])]
    .filter((id) => id !== undefined && id !== item.id && open.some((one) => one.id === id && !merged.has(id)));
  const clashOf = (item) => clashesOf([{ id: item.id }, ...[...busy].filter((id) => id !== item.id).map((id) => ({ id }))], specs || new Map(),
    { version: Math.max(config.version ?? 0, require("../lib/config").FORMAT), shared: config.planner?.sharedFiles || [] }).find((clash) => clash.a === item.id || clash.b === item.id);
  const why = (item) => {
    if (item.hold || item.stage === "hold") return `on hold: ${oneLine(item.hold?.reason || "held")}`;
    const waits = waitsOf(item);
    if (waits.length) return `waits for ${waits.map((id) => `#${id}`).join(", ")}`;
    if (needsSpec(item, extra)) return "no agreed spec";
    const clash = clashOf(item);
    if (clash) return `shares ${oneLine(clash.files[0] || `config FORMAT ${clash.format}`)} with #${clash.a === item.id ? clash.b : clash.a}`;
    if (full && !ready?.has(item.id)) return "all places taken";
    const held = unattended && require("./spec-ready").riskyHeld(store, item, { always: true });
    if (held) return held;
    return unattended && item.needs ? "needs you" : null;
  };
  // #1492 value 8: counted before the spec, overlap and places checks
  const startable = above.filter((item) => !busy.has(item.id) && !item.agent && !item.hold && WAITING.includes(item.stage) && !waitsOf(item).length);
  // #1492 value 1: by day, the first of them is at its turn once a place is free; without a spec its rounds are next
  const turn = !unattended && !full && startable[0] && needsSpec(startable[0], extra) ? startable[0] : null;
  const blocked = [], free = [];
  for (const item of above.filter((one) => !busy.has(one.id) && ([...WAITING, "hold"].includes(one.stage) || ready?.has(one.id)))) {
    const reason = why(item);
    if (reason) blocked.push({ item, reason });
    else free.push(item);
  }
  // #1256 value 8, the order kept here alone: most open stories wait for it, smallest estimate, the list
  const ctx = { store, facts, now, clone, kindOf: (id) => list.items.find((item) => item.id === id)?.kind || null, config };
  const keys = new Map(free.length > 1 ? free.map((item, at) => [item.id, [-open.filter((one) => waitsOf(one).includes(item.id)).length, storyEstimate(item, ctx).total, at]]) : []);
  if (free.length > 1) free.sort((x, y) => { const p = keys.get(x.id), q = keys.get(y.id); return p[0] - q[0] || p[1] - q[1] || p[2] - q[2]; });
  const next = free.find((item) => !ready?.has(item.id)) || null;
  // each pick takes a place and its files before the next
  const picks = [];
  let places = cap - mains.inFlight(list).filter((item) => item.agent || !ready?.has(item.id)).length;
  for (const item of free.filter((one) => ready?.has(one.id))) {
    const clash = clashOf(item);
    if (clash) blocked.push({ item, reason: `shares ${oneLine(clash.files[0] || `config FORMAT ${clash.format}`)} with #${clash.a === item.id ? clash.b : clash.a}` });
    else if (places <= 0) blocked.push({ item, reason: "all places taken" });
    else { picks.push(item); busy.add(item.id); places -= 1; }
  }
  return { next, turn, picks, blocked, reached: list.line ? reachedText(list, { store, config, facts, clone, unattended, now, above, next, merged, startable: startable.length }) : "" };
}

function reachedText(list, { store, config, facts, clone, unattended, now, above, next, merged, startable }) {
  const running = above.some((item) => item.agent || (RUNNING.includes(item.stage) && item.stage !== "spec"));
  // planning is due while few can start and an idea or a story below the line exists
  const due = !unattended && startable <= 3 && list.items.some((item) => item.stage !== "done" && !merged.has(item.id) && !above.includes(item))
    ? "Planning is due: trickster next planning" : "";
  if (unattended ? next || running : above.length) return due && `Line nearly reached: ${startable} can still start. ${due}`;
  const named = (item) => `#${item.id} (${titleOf(item)})`;
  // #1192 value 6: every open workflow gap is named, before the stories
  const open = list.items.filter((item) => item.gap && !item.resolution && item.stage !== "done");
  const counted = require("./gap-place").countsLine(store);
  const gaps = `${open.length ? ` Open workflow gaps: ${open.map(named).join(", ")}.` : ""}${counted ? ` ${counted}.` : ""}`;
  const rest = sorted(list).filter((item) => item.stage !== "done" && !merged.has(item.id));
  if (unattended) return `Line reached: no new build.${gaps}`;
  const count = countOf(list, facts);
  const ctx = { store, facts, now, clone, kindOf: (id) => list.items.find((item) => item.id === id)?.kind || null, config };
  const five = rest.slice(0, 5).map((item) => `${named(item)} ${storyEstimate(item, ctx).total} min`);
  return `Line reached: ${count.done} of ${count.all} done.${gaps}${five.length ? ` Next in the list: ${five.join(", ")}` : ""}${due && `. ${due}`}`;
}

/** Night run on, or Away: nobody is there to pick the next stretch */
const unattendedOf = (store) => Boolean(require("../lib/switches").nightOn(store.root)) || require("../lib/workflow-mode").currentMode(store.root, store.config) === "Away";

/** The lines of the terminal: what starts, why the others above the line do not, and the line reached */
function lines(list, store) {
  if (!list.line) return [];
  const { next, turn, blocked, reached } = startsOf(list, { store, unattended: unattendedOf(store) });
  return [...(next ? [`next: #${next.id} ${titleOf(next)}`] : []), ...(turn ? [`next: #${turn.id} ${titleOf(turn)}: its question rounds`] : []), ...blocked.map(({ item, reason }) => `  #${item.id} (${titleOf(item)}): ${reason}`), ...(reached ? [reached] : [])];
}

module.exports = { startsOf, lines, unattendedOf };
