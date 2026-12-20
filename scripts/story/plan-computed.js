// The next steps are computed (#981): open ship-blockers, the owner's typed steps, then every open
// story of the active tracks; a story once. Nothing computed is stored. `fileBatch` files a batch story in no track into General.
// Tests: test/journeys/plan-computed.test.js.
const { theme, part } = require("./mains");
const { DONE_IDS } = require("./status-state");

const SKIPPED = ["inbox", "hold"];
const waitsOf = (item, specs) => [...new Set([...(item.after || []).map((entry) => entry.id).filter((id) => id !== undefined), ...(specs?.get(item.id)?.depends || [])])];

/** The rows: blockers, typed rows (`typed`, built by the caller), the tracks' open stories, the batch's unfiled ones. Context: list, active tracks, specs, states, rowOf, nameOf, shown(item): a merged one inside the status window */
function computedSteps({ list, active, typed, specs, states, rowOf, nameOf, shown, unfiled = [] }) {
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const live = (item) => item && !SKIPPED.includes(item.stage) && (item.stage !== "done" || shown(item));
  const mk = (item) => {
    const row = rowOf(item);
    return { n: null, text: `${nameOf(item)}${row.parts ? ` ${row.parts}` : ""}`, state: { id: row.state.id, text: row.state.text }, done: DONE_IDS.includes(row.state.id), story: item.id, pr: null };
  };
  const blockers = list.items.filter((item) => item.tag === "ship-blocker" && !theme(item) && live(item) && item.stage !== "done");
  const seen = new Set([...blockers.map((item) => item.id), ...typed.map((row) => row.story).filter(Boolean)]);
  const own = typed.filter((row) => !blockers.some((item) => item.id === row.story));
  const wanted = [...active.flatMap((track) => track.stories), ...unfiled].flatMap((id) => {
    const item = byId.get(id), main = byId.get(item?.parent)?.level === "main" ? byId.get(item.parent) : item; // a main story is one row
    if (!live(main) || seen.has(main.id)) return [];
    seen.add(main.id);
    return [main];
  });
  const order = [], placed = new Set();
  const place = (item) => {
    if (placed.has(item.id)) return;
    placed.add(item.id);
    for (const id of waitsOf(item, specs)) { const wait = wanted.find((one) => one.id === id); if (wait && !DONE_IDS.includes(states.get(id)?.id)) place(wait); }
    order.push(item);
  };
  wanted.forEach(place);
  return { blockers: blockers.map(mk), rows: [...blockers.map(mk), ...own, ...order.map(mk)] };
}

/** The plan's feature table and what changed in it; null with no plan (no batch, or an old one). Context: states, mergedAt (id → ts), nameOf, clean */
function planView(list, { states, mergedAt, nameOf, clean }) {
  const B = require("./batch"), features = B.featuresOf(list);
  const changes = list.batch?.changes || [];
  // no plan: no batch, or an old one (a listed story that is no main story); a plan whose features all left still lists them
  const old = (list.batch?.ids || []).some((id) => list.items.some((item) => item.id === id && item.level !== "main" && !B.blocker(item)));
  if (!features.length && (old || !changes.length)) return null;
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const inside = (item) => features.some((one) => one.id === item.id || one.id === item.parent);
  const dropped = list.items.filter((item) => !item.inbox && !part(item) && inside(item)); // a dropped feature too
  const counted = B.counted(list).filter(part);
  const rows = features.map((feature, at) => {
    const parts = counted.filter((item) => item.id === feature.id || item.parent === feature.id);
    const left = changes.filter((one) => one.type === "left" && one.from === feature.id && one.id !== feature.id && byId.get(one.id)?.parent !== feature.id).map((one) => one.id);
    const joined = new Set(changes.filter((one) => one.type === "joined" && (byId.get(one.id)?.parent === feature.id || left.includes(one.id))).map((one) => one.id));
    const gone = new Set([...dropped.filter((item) => item.id === feature.id || item.parent === feature.id).map((item) => item.id),
      ...left]);
    return { n: at + 1, id: feature.id, text: nameOf(feature), total: parts.length, added: joined.size,
      done: parts.filter((item) => states.get(item.id).id === "merged" || mergedAt.has(String(item.id))).length,
      out: gone.size };
  });
  const line = ({ type, id, from, title, at, why }) => `${type === "joined" ? "Added" : "Taken out"}: ${byId.has(id) || title ? nameOf(byId.get(id) || { id, title }) : `#${id}`}${from && from !== id ? ` from #${from}` : ""} ${String(at).slice(0, 10)}: ${clean(why, 80)}`;
  const lines = [...changes, ...dropped.map(({ id, resolution: r }) => ({ id, at: r.at, why: r.reason || `${r.kind}${r.to ? ` to #${r.to}` : ""}` }))]
    .sort((a, b) => String(a.at).localeCompare(String(b.at))).map(line); // by date: the view keeps the last ones
  const blockers = list.items.filter((item) => B.blocker(item) && !theme(item) && !SKIPPED.includes(item.stage) && item.stage !== "done" && !inside(item));
  return { rows, lines, blockers: blockers.map(nameOf) };
}

/** `batch set`: each open batch story in no track goes to the end of the track General (made when missing); the ones with no room are returned */
function fileBatch(store, ids) {
  return require("./placement").fileBatch(store, ids);
}

module.exports = { computedSteps, planView, fileBatch };
