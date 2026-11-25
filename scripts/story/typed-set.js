// A typed change of a story's fields, as `trickster story set` and the dashboard make it (one gate for both): a stage,
// agent or PR a fact decided is refused unless forced (the force recorded as a forced fact), a kind fixed by a card or
// a started agent is refused, and every story rule (stories.js, rules.js) applies on save. Tests:
// test/phase3-stories.test.js, test/phase6-dashboard.test.js.
const S = require("./stories");

// The fields a fact decides (sync.js factsDecided): typed only with a forced reason
const DERIVED = ["stage", "agent", "pr"];

/** { status, item } or { status, error } */
function typedSet(store, id, fields, { by = "claude", force, actor = by, now = store.now(), expect } = {}) {
  const item = store.read().items.find((one) => String(one.id) === String(id));
  const decided = DERIVED.filter((key) => key in fields && item?.factsDecided?.[key]);
  const fixed = item && "kind" in fields && fields.kind !== item.kind ? require("./cards").kindFixed(store, item) : null;
  if (fixed) return { status: 409, error: fixed };
  if (decided.length && !force) {
    return { status: 409, error: decided.map((key) => `#${id} ${key} follows from ${item.factsDecided[key].fact}: record a fact, or --force "<reason>"`).join("\n") };
  }
  const forced = Object.fromEntries(decided.map((key) => [key, fields[key]]));
  const typed = Object.fromEntries(Object.entries(fields).filter(([key]) => !decided.includes(key)));
  let result = Object.keys(typed).length || !decided.length ? store.change((list) => S.setStory(list, String(id), typed, { by, now, expect, kinds: store.kinds })) : { status: 200, item };
  if (!result.error && decided.length) {
    const recorded = store.record({ story: String(id), kind: "forced", by: actor, data: { fields: forced, reason: force } });
    if (recorded.error) return { status: 409, error: recorded.error };
    result = { status: 200, item: store.read().items.find((one) => String(one.id) === String(id)) };
  }
  return result;
}

module.exports = { typedSet };
