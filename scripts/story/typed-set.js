// A typed change of a story's fields, as `trickster story set` and the dashboard make it (one gate for both): a stage,
// agent or PR a fact decided is refused unless forced (the force recorded as a forced fact), a kind fixed by a card or
// a started agent is refused, and every story rule (stories.js, rules.js) applies on save. Tests:
// test/phase3-stories.test.js, test/phase6-dashboard.test.js.
const S = require("./stories");
const Inbox = require("./inbox");

// The fields a fact decides (sync.js factsDecided): typed only with a forced reason
const DERIVED = ["stage", "agent", "pr"];

/** The one agent gate: an agent's done, drop, decline or wont-do is a `later` log entry (a proposal), never the change */
function agentProposal(list, id, label, reason, { by, now }) {
  const found = S.find(list, id);
  return found.error ? found : Inbox.proposal(list, found.item, `${label}: ${reason || found.item.title}`, { by, now });
}

/** { status, item } or { status, error } */
function typedSet(store, id, fields, { by = "claude", force, actor = by, now = store.now(), expect, agent = Boolean(process.env.TRICKSTER_AGENT) } = {}) {
  // a subagent never forces (owner 29-11): cli.js asks the call log (call-log.js) and TRICKSTER_AGENT; this second layer sees only the variable
  if (agent && force !== undefined) return { status: 403, error: `a subagent's --force is refused: only the main conversation forces a field (${actor})` };
  const list = store.read();
  const item = list.items.find((one) => String(one.id) === String(id));
  if (item && ("pr" in fields || "branch" in fields)) {
    const linked = S.linkFrom(fields, item.link);
    if (linked.error) return linked;
    const conflict = require("./links").samePr(item, linked.link || { pr: null, branch: null }, list.view);
    if (conflict) return { status: 409, error: conflict };
  }
  if (item && agent && (fields.stage === "done" || fields.resolution?.kind === "wont-do" || fields.drop)) {
    return store.change((list) => agentProposal(list, id, "Close", fields.resolution?.reason || fields.reason || force, { by: actor, now }));
  }
  const closed = list.view?.prs?.[item?.link?.pr]?.state === "CLOSED";
  const decided = DERIVED.filter((key) => key in fields && item?.factsDecided?.[key] && !(key === "pr" && closed));
  const fixed = item && "kind" in fields && fields.kind !== item.kind ? require("./cards").kindFixed(store, item) : null;
  if (fixed) return { status: 409, error: fixed };
  if (decided.length && !force) {
    return { status: 409, error: decided.map((key) => `#${id} ${key} follows from ${item.factsDecided[key].fact}: record a fact, or --force "<reason>"`).join("\n") };
  }
  // every field typed with --force leaves a forced fact, decided by a fact or not (story check and the retro list them)
  const forcedKeys = force ? DERIVED.filter((key) => key in fields) : [];
  const forced = Object.fromEntries(forcedKeys.map((key) => [key, fields[key]]));
  const typed = Object.fromEntries(Object.entries(fields).filter(([key]) => !decided.includes(key)));
  let result = Object.keys(typed).length || !decided.length ? store.change((list) => S.setStory(list, String(id), typed, { by, now, expect, kinds: store.kinds, config: store.config })) : { status: 200, item };
  if (!result.error && forcedKeys.length) {
    const recorded = store.record({ story: String(id), kind: "forced", by: actor, via: "forced", agent: agent ? actor : null, data: { fields: forced, reason: force } });
    if (recorded.error) return { status: 409, error: recorded.error };
    result = { status: 200, item: store.read().items.find((one) => String(one.id) === String(id)) };
  }
  return result;
}

module.exports = { typedSet, agentProposal };
