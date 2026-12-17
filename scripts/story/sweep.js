// The board sweep (docs/specs/board-sweep.md, story #283): one pass over the list that proposes every triage exit, every
// home for buried work, the quick wins and the planner's path. Pure and read-only; `trickster story sweep` prints it and
// `story sweep apply` (sweep-apply.js) writes what the owner accepted. Tests: test/story-sweep.test.js,
// test/journeys/sweep.test.js.
const planner = require("./planner");
const { AGENT_REPORT, IDEA } = require("./migrate-steps");
const { wake } = require("./management-facts");
const { localIdOf } = require("./sync");
const { groupOf } = require("./stages");
const { storyEstimate } = require("./estimates");

const DAY = 86400000;
const QUICK = ["S", "M"];
const sizeOf = (item) => (["S", "M", "L"].includes(item?.size) ? item.size : "M"); // unsized counts as M, as estimates.js
const ageOf = (at, now) => Math.max(0, Math.floor((now - (Date.parse(at) || now)) / DAY));
const namedId = (text, self) => [...String(text ?? "").matchAll(/#(\d+)(?!\d)/g)].map((match) => Number(match[1])).find((id) => id !== self);
// An entry as its apply item (Spec values "Apply file") plus ageDays; `text` kept for a re-home's line
const strip = ({ named, stepSize, since, ...entry }) => entry;
// Oldest first: the exact time (`since`, ms), then the id and step
const byAge = (a, b) => a.since - b.since || a.id - b.id || (a.step ?? 0) - (b.step ?? 0);

/** The Inbox items to triage: not snoozed, or woken by management-facts' `wake`; oldest first, each its proposed exit */
function triageOf(items, { now, facts = [], clone = null } = {}) {
  const counts = new Map();
  for (const fact of facts) { const id = localIdOf(fact, clone); if (id !== null) counts.set(id, (counts.get(id) || 0) + 1); }
  const inbox = items.filter((item) => item.stage === "inbox" && item.level !== "main");
  const woken = wake({ items: inbox }, counts, now, []).items.filter((item) => !item.snoozeUntil && !item.snoozeOn);
  return woken.map((item) => {
    const named = items.find((one) => one.id === namedId(`${item.title} ${item.details || ""}`, item.id));
    const exit = !named ? { exit: "accept", ...(item.parent ? { main: item.parent } : {}), size: sizeOf(item), ...(item.tag === "leverage" ? { tag: "leverage" } : {}) }
      : named.level === "main" ? { exit: "accept", main: named.id, size: sizeOf(item) }
        : { exit: planner.isOpen(named) ? "accept" : "duplicate", target: named.id };
    return { kind: "triage", id: item.id, ...exit, updatedAt: item.updatedAt, ageDays: ageOf(item.touchedAt, now), since: Date.parse(item.touchedAt) || now, named: Boolean(named) };
  }).sort(byAge);
}

/** The home of a buried step: the open story its text names, else the one open story under the same main, else none */
function homeOf(items, item, text) {
  const open = items.filter(planner.isOpen);
  const named = open.find((one) => one.id === namedId(text, item.id));
  if (named) return named.id;
  const siblings = item.parent ? open.filter((one) => one.parent === item.parent && one.id !== item.id) : [];
  return siblings.length === 1 ? siblings[0].id : undefined;
}

/** Re-home (open steps on a Done story, IDEA steps anywhere) and Auto (agent-name prefixes, #276's rule), oldest first */
function buriedOf(items, now) {
  const rehome = [], auto = [];
  for (const item of items.filter((one) => one.stage !== "inbox")) {
    for (const step of (item.steps || []).filter((one) => !one.done && !one.resolution)) {
      const text = String(step.text ?? "").trim();
      if (AGENT_REPORT.test(text)) { auto.push({ id: item.id, step: step.id, text }); continue; }
      if (item.stage !== "done" && !IDEA.test(text)) continue;
      const target = homeOf(items, item, text);
      rehome.push({ kind: "rehome", id: item.id, step: step.id, exit: "moved", ...(target !== undefined ? { target } : {}), updatedAt: item.updatedAt,
        ageDays: ageOf(step.addedAt || step.at, now), since: Date.parse(step.addedAt || step.at) || now, text, ...(step.size ? { stepSize: step.size } : {}) });
    }
  }
  return { rehome: rehome.sort(byAge), auto };
}

/** Quick wins: Next, Inbox and Re-home candidates of size S or M, ranked by waiters, then `leverage`, then the estimate */
function quickWinsOf(items, triage, rehome, ctx, limit) {
  const open = items.filter(planner.isOpen);
  const waiters = (id) => open.filter((item) => (item.after || []).some((entry) => entry.id === id)).map((item) => item.id).sort((a, b) => a - b);
  const next = items.filter((item) => item.level !== "main" && groupOf(item) === "next" && planner.isOpen(item)); // never a punch list (#917)
  const inbox = triage.filter((entry) => !entry.named).map((entry) => ({ item: { ...items.find((one) => one.id === entry.id), size: entry.size }, apply: entry }));
  const steps = rehome.filter((entry) => entry.stepSize).map((entry) => ({ item: { id: entry.id, title: entry.text, size: entry.stepSize }, apply: entry }));
  const all = [...next.map((item) => ({ item: { ...item, size: sizeOf(item) } })), ...inbox, ...steps].filter(({ item }) => QUICK.includes(item.size)).map(({ item, apply }) => ({
    id: item.id, title: item.title, size: item.size, unblocks: waiters(item.id), leverage: item.tag === "leverage",
    minutes: storyEstimate(item, ctx).total, ...(apply ? { apply: strip(apply) } : {}) }));
  return all.sort((a, b) => b.unblocks.length - a.unblocks.length || Number(b.leverage) - Number(a.leverage) || a.minutes - b.minutes || a.id - b.id).slice(0, limit);
}

/** The planner's part (docs/specs/planner.md, spec-aware-planner.md): the path, Parallel now, Parked, Postponed, cycles, clashes and merged */
function pathOf(list, session, ctx) {
  const { path, cycles } = planner.rankPath(list, ctx);
  return { path, parallel: planner.parallelNow(path, list, ctx.facts, planner.SLOTS, ctx.clone), parked: planner.offPath(list, path, ctx.facts, ctx.clone).map((item) => item.id),
    postponed: planner.postponed(list, session, ctx.facts, ctx.clone), cycles, clashes: planner.pathClashes(path, ctx), merged: planner.mergedOf(list, ctx.facts, ctx.clone).map((one) => one.id) };
}

/** Pure: the sweep of a list → { triage, rehome, quickWins, path, auto, counts }; ctx: { now, facts, session, config, clone, kindOf, specs }
 * (specs: specs.js's sources; without them, as on the dashboard, no Depends on order and no clashes) */
function sweep(list, { now = Date.now(), facts = [], session = null, config, clone = null, kindOf, specs, view = {} } = {}) {
  const items = list?.items || [];
  const { perSection, quickWins: most } = config.sweep;
  const ctx = { facts, now, clone, config, ...(kindOf ? { kindOf } : {}), ...(specs ? { specs } : {}) };
  const triage = []; // #713: Inbox proposals belong to the triage pass, never Quick wins.
  const { rehome, auto } = buriedOf(items, now);
  const quickWins = quickWinsOf(items, triage, rehome, ctx, most);
  const drafts = items.flatMap((item) => {
    const draft = require("./draft-prs").forStory(item, view);
    return draft && (item.hold || ["dropped", "drop", "wont-do", "parked"].includes(item.resolution?.kind))
      ? [`#${item.id}: draft PR #${draft.number} left open; close it: gh pr close ${draft.number}`] : [];
  });
  return { triage: triage.slice(0, perSection).map(strip), rehome: rehome.slice(0, perSection).map(strip), quickWins: quickWins.slice(0, perSection),
    ...(drafts.length ? { drafts } : {}),
    path: pathOf(list, session, ctx), auto, counts: { triage: triage.length, rehome: rehome.length, quickWins: quickWins.length } };
}

const exitLine = (entry) => entry.kind === "rehome" ? (entry.target ? `move to #${entry.target}` : "move to a new Inbox item")
  : entry.exit === "duplicate" ? `duplicate of #${entry.target}` : entry.target ? `accept as a step on #${entry.target}` : entry.main ? `accept under #${entry.main}` : "accept (home: your pick)";
const titleOf = (list, id) => planner.shortName(list.items.find((item) => item.id === id)?.title);

/** `trickster story sweep`'s text: Triage, Re-home, Quick wins, Path (`story plan --path`'s text unchanged), Auto */
function sweepText(list, swept, planText) {
  const section = (name, count, lines) => [`${name} (${count})`, ...(lines.length ? lines.map((line) => `  ${line}`) : ["  none"])];
  return [
    ...section("Re-home", swept.counts.rehome, swept.rehome.map((entry) => `#${entry.id}.${entry.step} (${titleOf(list, entry.id)}) · ${entry.ageDays} d · ${exitLine(entry)}`)),
    ...section("Quick wins", swept.counts.quickWins, swept.quickWins.map((entry) => `#${entry.id} (${planner.shortName(entry.title)}) · ${entry.size} · ${entry.minutes} min${entry.unblocks.length ? ` · unblocks ${entry.unblocks.map((id) => `#${id}`).join(", ")}` : ""}${entry.apply ? ` · ${exitLine(entry.apply)}` : ""}`)),
    ...(planText.startsWith("Path") ? [planText] : ["Path", `  ${planText}`]),
    ...section("Auto", swept.auto.length, swept.auto.map((entry) => `#${entry.id}.${entry.step} to the log: ${entry.text}`)),
    ...(swept.drafts?.length ? section("Draft leftovers", swept.drafts.length, swept.drafts) : []),
  ].join("\n");
}

module.exports = { sweep, sweepText, triageOf, buriedOf, exitLine };
