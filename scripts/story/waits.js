// Waits that check themselves (story #931). A hold names what ends it: stories (`item.after`, the
// links `story set --after` writes), pull requests, a date (`hold.until`); a wait in words only is asked again after `waitDays`.
// Pure rules (the day, the ends, the questions, the check of a new hold, the lines) and the `hold` and `resume` commands.
// Tests: test/unit/checked-waits.test.js, test/story/checked-waits.test.js, test/story/checked-waits-2.test.js.
const DAY = 86400000;
const MAX_HOPS = 5; // a duplicate or moved story is followed this many steps
const STUCK_DAYS = 28; // a checked hold that stood this long is asked
const noon = (day) => Date.parse(`${day}T12:00:00Z`);
/** The calendar day yyyy-mm-dd at a zone's offset east of UTC (the computer's own day) */
const dayOf = (ms, offsetMinutes = 0) => new Date(ms + offsetMinutes * 60000).toISOString().slice(0, 10);
const offsetOf = (ms) => -new Date(ms).getTimezoneOffset();
const plusDays = (day, n) => dayOf(noon(day) + n * DAY);
const daysBetween = (from, to) => Math.round((noon(to) - noon(from)) / DAY);
const goodDay = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(noon(value)) && dayOf(noon(value)) === value;
const oneLine = (text, max = 200) => require("./text").oneLine(text, max); // nothing typed reaches the terminal raw: no line break, no escape code
const USAGE = 'Usage: trickster story hold <id> "<why>" [--after <n>|"PR <n>"]… (--after | --until <yyyy-mm-dd> | --ask) | hold <id> --still-true';
const ddmm = (day) => `${day.slice(8, 10)}-${day.slice(5, 7)}`;
/** The distance of the next question: waitDays first, then twice the last, at most 28; null when waitDays is 0 */
const nextDays = (days, waitDays) => (!waitDays ? null : days == null ? waitDays : Math.min(28, days * 2));

/** The story clock: TRICKSTER_NOW only where the tests run (TRICKSTER_GH, their gh seam, is set); a real project never has it */
const clock = (env = process.env) => {
  const at = env.TRICKSTER_GH ? Date.parse(env.TRICKSTER_NOW || "") : NaN;
  return Number.isFinite(at) ? () => at : Date.now;
};

/** One awaited entry → { done: "<why>" } reached, { ask: "<cause>" } a question (never an end), or {} still waiting */
function entryState(list, entry, view = {}) {
  if (entry.pr !== undefined) {
    const state = view.prs?.[entry.pr]?.state;
    if (entry.mergedAt || state === "MERGED") return { done: `PR ${entry.pr} is merged` };
    return state === "CLOSED" ? { ask: `PR ${entry.pr} was closed` } : {};
  }
  let id = entry.id;
  const seen = new Set();
  for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
    const story = list.items.find((one) => one.id === id);
    if (!story) return { ask: `#${id} is gone` };
    if (seen.has(id)) return { ask: `#${entry.id} is in a circle of duplicates` };
    seen.add(id);
    const kind = story.resolution?.kind;
    if (kind === "done" || kind === "answered" || (story.stage === "done" && !kind)) return { done: `#${id} is done` };
    if (kind === "wont-do" || kind === "dropped") return { ask: `#${id} was dropped` };
    if (!["duplicate", "moved", "put into"].includes(kind)) return {};
    if (story.resolution.to === undefined) return { ask: `#${id} was moved` };
    id = Number(story.resolution.to);
  }
  return { ask: `#${entry.id} was passed on more than ${MAX_HOPS} times` };
}

/** { ended, why, question } of a held story: every end reached → ended; a cause that asks, or 28 days with no end, → question */
function ends(list, item, { view = list.view || {}, now, offsetMinutes = offsetOf(now) } = {}) {
  const hold = holdFrom(item.hold || {});
  const day = dayOf(now, offsetMinutes);
  const states = (item.after || []).map((entry) => entryState(list, entry, view));
  const checked = states.length > 0 || Boolean(hold.until);
  if (checked && states.every((one) => one.done) && (!hold.until || hold.until <= day)) {
    return { ended: true, why: [...states.map((one) => one.done), ...(hold.until ? [`${hold.until} is here`] : [])].join(", "), question: null };
  }
  const from = hold.until || hold.at;
  const stuck = checked && from && from <= day && daysBetween(from, day) >= STUCK_DAYS ? `no end after ${daysBetween(from, day)} days` : null;
  return { ended: false, why: null, question: states.find((one) => one.ask)?.ask || stuck };
}

/** The list with every hold whose ends are reached freed (log line by trickster, the mark `freed`), once; a mark over 14 days goes; the same list when nothing changed */
function release(list, now, view = list.view || {}, touched = []) {
  const { moveTo } = require("./moves");
  const { logEntry } = require("./management");
  const offsetMinutes = offsetOf(now);
  const day = dayOf(now, offsetMinutes);
  let changed = false;
  const items = list.items.map((item) => {
    if (item.freed && daysBetween(item.freed.at, day) > 14) { changed = true; const { freed, ...rest } = item; return rest; }
    if (!item.hold || item.resolution) return item;
    const result = ends(list, item, { view, now, offsetMinutes });
    if (!result.ended) return item;
    changed = true;
    touched.push(item.id);
    const stamp = noon(day); // one day, one result: a read twice gives the same mark and log line
    const woken = { ...moveTo({ ...item, stage: "hold" }, "todo", { now: stamp, by: "trickster", why: "free again" }), freed: { at: day, why: result.why } };
    return logEntry(woken, "note", `free again: ${result.why}`, { by: "trickster", now: stamp }).item || woken;
  });
  return changed ? { ...list, items } : list;
}

const refs = (entries) => entries.map((entry) => (entry.id !== undefined ? `#${entry.id} is done` : `PR ${entry.pr} is merged`));
const isOpen = (story) => story && story.stage !== "done" && !story.resolution;
const waitsOn = (list, from, target, seen = new Set()) => (list.items.find((one) => one.id === from)?.after || []).some((entry) => entry.id === target || (entry.id !== undefined && !seen.has(entry.id) && waitsOn(list, entry.id, target, seen.add(entry.id))));

/** The check of a new hold → { error } (nothing written) or { line, after, hold }; input: { why, after: [refs], until, ask }; one of after, until, ask (#1192 value 4) */
function check(list, id, input = {}, { now, offsetMinutes = offsetOf(now), waitDays = 7, view = list.view || {} } = {}) {
  const item = list.items.find((one) => one.id === Number(id));
  const day = dayOf(now, offsetMinutes);
  const { why = "", until } = input;
  if (until !== undefined) {
    if (!goodDay(until)) return { error: USAGE };
    if (until <= day) return { error: `--until must be a date in the future (today is ${day})` };
  }
  let after = [];
  if (input.after?.length) {
    const parsed = require("./links").parseAfter(list, item.id, input.after, item.after);
    if (parsed.error) return { error: oneLine(parsed.error, 300) };
    for (const entry of parsed.after) {
      const other = entry.id !== undefined && list.items.find((one) => one.id === entry.id);
      if (other && (other.inbox || other.stage === "inbox")) return { error: `#${other.id} is an idea in the Inbox: take it in first, then wait for it` };
      if (other && waitsOn(list, other.id, item.id)) return { error: `#${other.id} already waits for #${item.id}: that is a circle` };
    }
    after = parsed.after;
  } else if (!item.hold) after = (item.after || []).filter((entry) => !entryState(list, entry, view).done);
  if (!after.length && until === undefined && !input.ask) {
    const named = [...String(why).matchAll(/#(\d+)/g)].map((one) => Number(one[1])).find((number) => isOpen(list.items.find((one) => one.id === number)) && number !== item.id);
    return { error: named ? `the reason names #${named}: add --after ${named}, or --ask when that is not the wait` : "a hold names its end: --after <id>, --until <yyyy-mm-dd> or --ask (ask the user)" };
  }
  const hold = { reason: oneLine(why || "on hold"), at: day, ...(until ? { until } : {}) };
  if (after.length || until) {
    const story = refs(after).join(" and ");
    return { after, hold, line: story ? `Ends when ${story}${until ? ` and on ${until}` : ""}` : `Ends on ${until}` };
  }
  const days = nextDays(undefined, waitDays);
  if (days) Object.assign(hold, { ask: plusDays(day, days), days });
  return { after, hold, line: days ? `Nothing ends this by itself: asked again on ${ddmm(hold.ask)}` : "Nothing ends this by itself, and waitDays is 0: it is never asked" };
}

/** The hold a fact stores (`story hold`'s fact, the replay of a list rebuilt from its facts) */
// only what is well formed stays: a broken day or number is left out (a hold with a broken `until` is a wait in words), and the reason is one clean line
const holdFrom = (data) => ({ reason: oneLine(data.reason || "on hold"), ...Object.fromEntries(["at", "until", "ask"].filter((key) => goodDay(data[key])).map((key) => [key, data[key]])), ...(Number.isInteger(data.days) && data.days > 0 ? { days: data.days } : {}) });

/** The waits to ask today, oldest first, the one whose reason names a done story first: [{ id, line }]; none when waitDays is 0 */
function due(list, { view = list.view || {}, now, offsetMinutes = offsetOf(now), waitDays = 7 } = {}) {
  if (!waitDays) return [];
  const day = dayOf(now, offsetMinutes);
  const rows = [];
  for (const one of list.items) {
    if (!one.hold || one.resolution) continue;
    const item = { ...one, hold: holdFrom(one.hold) };
    if (item.hold.ask && item.hold.ask > day) continue;
    const result = ends(list, item, { view, now, offsetMinutes });
    const checked = (item.after || []).length > 0 || Boolean(item.hold.until);
    if (result.ended || (checked && !result.question)) continue;
    const named = checked ? null : [...String(item.hold.reason).matchAll(/#(\d+)/g)].map((one) => list.items.find((story) => story.id === Number(one[1]))).find((story) => ["done", "answered"].includes(story?.resolution?.kind));
    const note = result.question || (named ? `#${named.id} is done since ${ddmm(String(named.resolution.at || named.doneAt).slice(0, 10))}` : null);
    const age = item.hold.at ? daysBetween(item.hold.at, day) : null;
    rows.push({ id: item.id, named: Boolean(named), at: item.hold.at || "", line: `#${item.id} ${oneLine(item.title, 80)}: "${item.hold.reason}"${age === null ? "" : ` (${age} days)`}${note ? `; ${note}` : ""}` });
  }
  return rows.sort((a, b) => Number(b.named) - Number(a.named) || a.at.localeCompare(b.at));
}

/** The status lines of the stories that came free by themselves: at most `max`, then `+<n> more` */
function freeLines(items, max = 5, titleOf = (item) => require("./text").shortTitle(require("./text").oneLine(item.title, 200))) {
  const free = items.filter((item) => item.freed && item.stage !== "done");
  return [...free.slice(0, max).map((item) => `Free again: #${item.id} (${titleOf(item)}): ${item.freed.why}`), ...(free.length > max ? [`+${free.length - max} more`] : [])];
}

/** This clone's `waitDays` (its work profile; 7 when the profile cannot be read) */
const waitDaysOf = (store, settings) => {
  try { return require("../lib/workflow-mode").profileOf(store.root, store.config, settings).waitDays ?? 7; } catch { return 7; }
};

const VALUE_FLAGS = ["--after", "--until", "--by"];
/** What the owner decides is the main conversation's, never an agent's and never Away: a refusal, nothing changed. "" when allowed. */
function ownerRefusal(store, { env = process.env, cwd, caller }, { agent, away }) {
  if (env.TRICKSTER_AGENT || caller?.()) return `${agent}; nothing was changed`;
  return require("../lib/workflow-mode").currentMode(cwd || store.root, store.config) === "Away" ? `Away: ${away}; nothing was changed` : "";
}

/** The one write of a hold (the command and the dashboard's "On hold"), inside a `store.change`: stage, the open waits only
 *  as `after`, `hold` and its fact. `still`: "still true" leaves the waits as they are */
function writeHold(store, list, old, { hold, after, still = false }, opts) {
  const S = require("./stories");
  const held = Boolean(old.hold && !old.resolution);
  const write = !still && (held || after.length || old.after?.length);
  const fields = { ...(held ? {} : { stage: "hold" }), ...(write ? { after: after.length ? after.map((entry) => (entry.id !== undefined ? String(entry.id) : `PR ${entry.pr}`)) : ["none"] } : {}) };
  const stays = fields.after && require("./on-top").kept(store, old.id, after.map((entry) => entry.id)); // #1273: as `set --after`
  if (stays) return { status: 400, error: stays };
  const result = S.setStory(list, String(old.id), fields, { ...opts, why: hold.reason });
  if (!result.item) return result;
  const item = { ...result.item, hold };
  delete item.freed;
  const data = { ...hold, after: after.map(({ id, pr, name }) => ({ ...(id !== undefined ? { id } : { pr }), ...(name ? { name } : {}) })) };
  return { ...result, item, list: { ...result.list, items: result.list.items.map((one) => (one.id === item.id ? item : one)) }, facts: [{ story: String(item.id), kind: "hold", by: opts.by, data }] };
}

/** `story hold <id> "<why>" (--after <n>|"PR <n>"… | --until <date> | --ask)`, `hold <id> --still-true`, `resume <id>` (cli-more.js) */
function run(command, rest, { store, env = process.env, out, err, local, caller }) {
  const S = require("./stories");
  const fail = (line) => { err(line); return 1; };
  const target = local(rest[0]);
  if (target.error) return fail(target.error);
  const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
  const all = (name) => rest.flatMap((arg, at) => (arg === name && rest[at + 1] !== undefined ? [rest[at + 1]] : []));
  const by = option("--by") === "you" ? "you" : "claude";
  const now = store.now();
  const day = dayOf(now, offsetOf(now));
  const waitDays = waitDaysOf(store);
  const stillTrue = command === "hold" && rest.includes("--still-true");
  const why = rest.slice(1).find((arg, at, all) => !arg.startsWith("--") && !VALUE_FLAGS.includes(all[at - 1]));
  if (command === "hold" && !stillTrue && !why) return fail(USAGE);
  if (stillTrue) {
    const refused = ownerRefusal(store, { env, caller }, { agent: "Still true is the owner's answer: ask the main conversation to record it", away: "still true waits for your return" });
    if (refused) return fail(refused);
  }
  let line = null;
  const told = (verb) => (result) => {
    if (result.error) return fail(oneLine(result.error, 300));
    out(`${verb} #${result.item.id}: ${result.item.title}`);
    if (line) out(line);
    return 0;
  };
  const opts = { by, now, kinds: store.kinds, config: store.config };
  if (command === "resume") {
    return told("Resumed")(store.change((list) => {
      const found = S.find(list, target.id);
      const result = S.setStory(list, target.id, { stage: "todo" }, opts);
      if (!found.item?.hold || !result.item) return result;
      const item = { ...result.item, freed: { at: day, why: "resumed by hand" } };
      return { ...result, item, list: { ...result.list, items: result.list.items.map((one) => (one.id === item.id ? item : one)) } };
    }));
  }
  return told("Held")(store.change((list) => {
    const found = S.find(list, target.id);
    if (!found.item) return found;
    const old = found.item;
    let hold, entries;
    if (stillTrue) {
      if (!old.hold || old.resolution) return { status: 400, error: `#${old.id} is not on hold` };
      const checked = (old.after || []).length > 0 || Boolean(old.hold.until);
      const days = checked ? STUCK_DAYS : nextDays(old.hold.days, waitDays);
      hold = { ...holdFrom(old.hold), ...(days ? { ask: plusDays(day, days), ...(checked ? {} : { days }) } : {}) };
      entries = old.after || [];
      line = !days ? "Nothing is asked again: waitDays is 0" : `${checked ? "Ends as before; asked" : "Nothing ends this by itself: asked"} again on ${ddmm(hold.ask)}`;
    } else {
      const checked = check(list, old.id, { why, after: all("--after"), until: option("--until"), ask: rest.includes("--ask") }, { now, waitDays });
      if (checked.error) return { status: 400, error: checked.error };
      ({ hold, line } = checked);
      entries = checked.after;
      // an agent that holds again with the same ends keeps the stored day of the next question: still true is the owner's
      const same = (a, b) => JSON.stringify(a.map((one) => one.id ?? `PR ${one.pr}`).sort()) === JSON.stringify(b.map((one) => one.id ?? `PR ${one.pr}`).sort());
      if ((env.TRICKSTER_AGENT || caller()) && old.hold && !old.resolution && same(entries, old.after || []) && (hold.until || null) === (old.hold.until || null)) {
        const kept = holdFrom(old.hold);
        delete hold.ask; delete hold.days;
        Object.assign(hold, kept.ask ? { ask: kept.ask } : {}, kept.days ? { days: kept.days } : {});
      }
    }
    return writeHold(store, list, old, { hold, after: entries, still: stillTrue }, opts);
  }));
}

module.exports = { ownerRefusal, dayOf, offsetOf, plusDays, daysBetween, ddmm, nextDays, clock, entryState, ends, release, check, holdFrom, due, freeLines, waitDaysOf, writeHold, run };
