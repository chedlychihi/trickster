// The next steps are computed (#981, docs/specs/plan-computed.md): open ship-blockers, the owner's typed steps, then every open
// story of the active tracks; a story once. Nothing computed is stored. `fileBatch` files a batch story in no track into General.
// Tests: test/journeys/plan-computed.test.js.
const { DONE_IDS } = require("./status-state");
const { activeOf, write } = require("./tracks");
const { slug } = require("./stages");
const { oneLine } = require("./text");

const SKIPPED = ["inbox", "hold"];
const TRACK_MAX = 9, STORIES_MAX = 60;
const waitsOf = (item, specs) => [...new Set([...(item.after || []).map((entry) => entry.id).filter((id) => id !== undefined), ...(specs?.get(item.id)?.depends || [])])];

/** The rows: blockers, typed rows (`typed`, built by the caller), the tracks' open stories, the batch's unfiled ones. Context: list, active tracks, specs, states, rowOf, nameOf, shown(item): a merged one inside the status window */
function computedSteps({ list, active, typed, specs, states, rowOf, nameOf, shown, unfiled = [] }) {
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const live = (item) => item && !SKIPPED.includes(item.stage) && (item.stage !== "done" || shown(item));
  const mk = (item) => {
    const row = rowOf(item);
    return { n: null, text: `${nameOf(item)}${row.parts ? ` ${row.parts}` : ""}`, state: { id: row.state.id, text: row.state.text }, done: DONE_IDS.includes(row.state.id), story: item.id, pr: null };
  };
  const blockers = list.items.filter((item) => item.tag === "ship-blocker" && item.level !== "main" && live(item) && item.stage !== "done");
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

/** `batch set`: each open batch story in no track goes to the end of the track General (made when missing); the ones with no room are returned */
function fileBatch(store, ids) {
  const unfiled = [];
  const done = write(store, (plan, list) => {
    const active = activeOf(plan);
    const tracked = (id) => active.some((track) => track.stories.includes(id));
    const loose = ids.filter((id) => { const item = list.items.find((one) => one.id === id); return item && item.stage !== "done" && !tracked(id) && !(item.parent && tracked(item.parent)); });
    if (!loose.length) return { plan, said: "" };
    let general = active.find((track) => track.id === slug("General"));
    if (!general && active.length >= TRACK_MAX) { unfiled.push(...loose); return { plan, said: "" }; }
    const room = STORIES_MAX - (general?.stories.length || 0);
    const placed = loose.slice(0, Math.max(0, room));
    unfiled.push(...loose.slice(placed.length));
    if (!placed.length) return { plan, said: "" };
    general = { ...(general || { id: slug("General"), name: "General", direction: "Stories filed from a batch with no other track", retiredAt: null }), stories: [...(general?.stories || []), ...placed] };
    const tracks = active.some((track) => track.id === general.id) ? plan.tracks.map((track) => (track.id === general.id ? general : track)) : [...active, general, ...plan.tracks.filter((track) => track.retiredAt)];
    return { plan: { ...plan, tracks }, said: `Filed in track General: ${placed.map((id) => `#${id}`).join(", ")}`, noted: placed.map((id) => [id, "Added to track general"]) };
  });
  return { said: done.error ? "" : done.said, error: done.error ? oneLine(done.error, 160) : "", unfiled };
}

module.exports = { computedSteps, fileBatch };
