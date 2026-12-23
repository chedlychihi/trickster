// Tracks and Needs-you notes (part 1b, values 13-17), kept on the story list (#1191): `list.tracks`, `story.track`, `list.needs`.
// `readPlan` answers them in the old plan shape. A write is one `store.change` call. Tests: test/story/status-tracks.test.js.
const path = require("node:path");
const S = require("./stories");
const { logEntry } = require("./management");
const { readFacts } = require("./facts");
const { localIdOf } = require("./sync");
const { parseRef } = require("./clone");
const { slug } = require("./stages");
const { stateOf } = require("./status-state");
const { oneLine, iso, refused } = require("./text");
const { readState, UnreadableStateError } = require("../lib/state-read");
const OneList = require("./one-list");

const MAX = { tracks: 9, id: 30, name: 60, direction: 120, stories: 60, retired: 20, needs: 12, text: 160 };
const activeOf = (plan) => (plan.tracks || []).filter((track) => !track.retiredAt);

/** { version, tracks: [{ id, name, stories, retiredAt }], needs }, worked out from the list (a list of format 3: from it and
 * plan.json); a file that does not parse or that a newer trickster wrote is { unreadable: true } */
function readPlan(dir) {
  const file = path.join(dir, "stories.json");
  try {
    let list = readState(file, null) || { version: OneList.VERSION, items: [] };
    if (!Array.isArray(list.items)) throw new Error("invalid list structure");
    if (list.version < OneList.VERSION) {
      const old = OneList.oldPlan(dir, list);
      if (old.unreadable) throw old.error;
      list = OneList.convert(list, old);
    }
    return planOf(list);
  } catch (error) {
    return { unreadable: true, stateError: error instanceof UnreadableStateError ? error : new UnreadableStateError(file, error) };
  }
}
const planOf = (list) => ({ version: 1, tracks: OneList.tracksOf(list), needs: list.needs || [], ...(list.declined ? { declined: list.declined } : {}) });

/** A changed plan put back onto the list: the tracks' names, each story's track, the notes */
function fold(list, plan) {
  const home = new Map();
  for (const track of activeOf(plan)) for (const id of track.stories) home.set(id, track.id);
  const listed = new Set(activeOf(planOf(list)).flatMap((track) => track.stories));
  const items = list.items.map((item) => {
    if (home.has(item.id)) return { ...item, track: home.get(item.id) };
    const { track, ...rest } = item;
    return listed.has(item.id) || !activeOf(plan).some((one) => one.id === track) ? rest : item;
  });
  return { ...list, items, tracks: plan.tracks.map(({ stories, ...track }) => track), needs: plan.needs, ...(plan.declined ? { declined: plan.declined } : {}) };
}

/** The facts with their story as this clone's number (a string); another clone's are left out */
const localFacts = (store) => {
  const clone = store.clone();
  return readFacts(store.factsFile).facts.map((fact) => ({ ...fact, story: localIdOf(fact, clone) })).filter((fact) => fact.story !== null).map((fact) => ({ ...fact, story: String(fact.story) }));
};

/** The active tracks as read: removed and ended stories leave; one merged into another is replaced by it, when that is in no track */
function cleanTracks(tracks, list, facts) {
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const into = new Map(facts.filter((fact) => fact.kind === "merged-into").map((fact) => [Number(fact.story), parseRef(fact.data?.into)?.id]));
  const stays = (id) => byId.has(id) && !(byId.get(id).stage === "done" && stateOf(byId.get(id), {}).id === "ended");
  const taken = new Set(tracks.flatMap((track) => track.stories).filter(stays));
  return tracks.map((track) => ({ ...track, stories: track.stories.flatMap((id) => {
    if (stays(id)) return [id];
    let next = id;
    for (const seen = new Set(); into.has(next) && !seen.has(next); next = into.get(next)) seen.add(next);
    if (next === id || !stays(next) || taken.has(next)) return [];
    taken.add(next);
    return [next];
  }) }));
}

/** One write under the list's lock: apply(plan, list) → { plan, said, noted?: [[id, text]] } or a refusal */
function write(store, apply) {
  return store.change((list) => {
    const plan = planOf(list);
    const retired = plan.tracks.filter((track) => track.retiredAt);
    const result = apply({ ...plan, tracks: [...cleanTracks(activeOf(plan), list, localFacts(store)), ...retired] }, list);
    if (result.error) return result;
    let next = fold(list, result.plan);
    // Placement is metadata: on a punch list it must never become one of the numbered findings.
    for (const [id, text] of result.noted || []) {
      const noted = S.withItem(next, id, (item) => require("./list-notes").isPunch(item) ? { item } : logEntry(item, "note", text, { now: store.now() }), { now: store.now() });
      if (noted.error) return noted;
      next = noted.list;
    }
    return { status: 200, said: result.said, list: next };
  });
}

const length = (text) => [...text].length;
const lineProblem = (what, text, max) => (!text || length(text) > max || /[\r\n\u2028\u2029]/.test(text) ? `A ${what} is one line of 1 to ${max} characters` : null);
const nameProblem = (name, others) => {
  const bad = lineProblem("track name", name, MAX.name);
  if (bad) return bad;
  if (!/[a-z0-9]/i.test(name) || slug(name).length > MAX.id) return `A track name gives an id of 1 to ${MAX.id} letters and digits: choose a shorter or plainer name`;
  const same = others.find((track) => track.id === slug(name) || slug(track.name) === slug(name));
  return same ? `Track ${same.id} has that name: choose another` : null;
};

/** The active track of an id or its printed number */
const pick = (active, ref) => active.find((track) => track.id === ref) || (/^\d+$/.test(ref || "") ? active[Number(ref) - 1] : undefined);
const unknown = (ref) => refused(404, `No active track "${ref ?? ""}": trickster story track list`);
const said = (active, track, what) => `Track ${active.indexOf(track) + 1} (${oneLine(track.name, MAX.name)}): ${what}`;
const count = (n) => `${n} ${n === 1 ? "story" : "stories"}`;

const mergedCount = (track, list) => track.stories.filter((id) => {
  const item = list.items.find((one) => one.id === id);
  return item?.stage === "done" && stateOf(item, {}).id === "merged";
}).length;

function doneLines(plan, list, facts = []) {
  return cleanTracks(activeOf(plan), list, facts).flatMap((track) => {
    const n = mergedCount(track, list);
    return n && n === track.stories.length && n > (track.keptAt || 0) ? [`Track ${oneLine(track.name, MAX.name)}: all ${n} stories merged: close it?`] : [];
  });
}

/** The accept is already saved. Track failure is reported without undoing that write. */
function fillAccepted(store, id, ref) {
  try {
    const done = write(store, (plan, list) => {
      const active = activeOf(plan), track = pick(active, ref);
      if (!track) return unknown(ref);
      const result = VERBS.move({ words: [String(id), ref] }, plan, list);
      return result.error ? result : { ...result, said: `#${id} added to track ${oneLine(track.name, MAX.name)}` };
    });
    return done.error ? `#${id} in no track (${ref}): ${done.error}` : done.said;
  } catch (error) { return `#${id} in no track (${ref}): ${error.message}`; }
}

/** The refusal for stories placed into `target` (active: the tracks as they would be), or null */
function placeProblem(list, active, target, ids) {
  const trackOf = (id) => active.find((track) => track.stories.includes(id));
  if (target.stories.length > MAX.stories) return `A track holds ${MAX.stories} stories: remove one first`;
  for (const id of ids) {
    const item = list.items.find((one) => one.id === id);
    if (!item) return `No story #${id}`;
    if (item.stage === "done") return `#${id} is closed: a track takes open stories`;
    const home = item.parent && trackOf(item.parent);
    if (home && home !== target) return `#${id} is a part of #${item.parent}, which is in track ${home.id}: trickster story track move ${id} ${home.id}`;
    const away = list.items.find((one) => one.parent === id && trackOf(one.id) && trackOf(one.id) !== target);
    if (away) return `#${id} has part #${away.id} in track ${trackOf(away.id).id}: trickster story track remove ${away.id} first`;
  }
  return null;
}

/** The verbs of `story track`: (plan, list) → a write's result. input: { words, name, direction, tracks, first, before, now } */
const VERBS = {
  decline({ words: [name = ""], now }, plan) {
    const bad = lineProblem("track name", name.trim(), MAX.name);
    if (bad) return refused(400, bad);
    const declined = [...(plan.declined || []).filter((one) => slug(one.name) !== slug(name)), { name: name.trim(), at: iso(now) }].slice(-20);
    return { plan: { ...plan, declined }, said: `Track ${oneLine(name, MAX.name)}: declined` };
  },
  keep({ words: [ref] }, plan, list) {
    const active = activeOf(plan), track = pick(active, ref);
    if (!track) return unknown(ref);
    return { plan: { ...plan, tracks: plan.tracks.map((one) => one === track ? { ...one, keptAt: mergedCount(track, list) } : one) }, said: said(active, track, "kept open") };
  },
  add({ words: [name = "", ...ids], direction = "" }, plan, list) {
    const active = activeOf(plan);
    if (active.length >= MAX.tracks) return refused(409, `${MAX.tracks} tracks are active: retire one first`);
    const bad = nameProblem(name.trim(), active) || lineProblem("direction", direction.trim(), MAX.direction);
    if (bad) return refused(400, bad);
    const stories = [...new Set(ids.map(Number))];
    const held = stories.map((id) => [id, active.find((track) => track.stories.includes(id))]).find(([, track]) => track);
    if (held) return refused(409, `#${held[0]} is in track ${held[1].id}: trickster story track move ${held[0]} ${slug(name)} (after adding the track without it)`);
    const track = { id: slug(name.trim()), name: name.trim(), direction: direction.trim(), stories, retiredAt: null };
    const problem = placeProblem(list, [...active, track], track, stories);
    if (problem) return refused(409, problem);
    return { plan: { ...plan, tracks: [...plan.tracks, track] }, said: said([...active, track], track, `added, ${count(stories.length)}`), noted: stories.map((id) => [id, `Added to track ${track.id}`]) };
  },
  set({ words: [ref], name, direction }, plan) {
    const active = activeOf(plan);
    const track = pick(active, ref);
    if (!track) return unknown(ref);
    if (name === undefined && direction === undefined) return refused(400, 'Usage: trickster story track set <track> [--name "<name>"] [--direction "<line>"]');
    const bad = (name === undefined ? null : nameProblem(name.trim(), active.filter((one) => one !== track))) || (direction === undefined ? null : lineProblem("direction", direction.trim(), MAX.direction));
    if (bad) return refused(400, bad);
    const next = { ...track, ...(name === undefined ? {} : { name: name.trim() }), ...(direction === undefined ? {} : { direction: direction.trim() }) };
    return { plan: { ...plan, tracks: plan.tracks.map((one) => (one === track ? next : one)) }, said: said(active.map((one) => (one === track ? next : one)), next, "updated") };
  },
  first({ words: [ref] }, plan) {
    const active = activeOf(plan), track = pick(active, ref);
    if (!track) return unknown(ref);
    return { plan: { ...plan, tracks: [track, ...plan.tracks.filter((one) => one !== track)] }, said: said([track, ...active.filter((one) => one !== track)], track, "first") };
  },
  order({ words, tracks }, plan) {
    const active = activeOf(plan);
    if (tracks) {
      const ordered = words.map((ref) => pick(active, ref));
      if (ordered.length !== active.length || new Set(ordered).size !== active.length || ordered.includes(undefined)) return refused(400, `Name every active track once: ${active.map((one) => one.id).join(" ")}`);
      return { plan: { ...plan, tracks: [...ordered, ...plan.tracks.filter((one) => one.retiredAt)] }, said: `Tracks: ${ordered.map((one) => one.id).join(", ")}` };
    }
    const [ref, ...ids] = words;
    const track = pick(active, ref);
    if (!track) return unknown(ref);
    const stories = ids.map(Number);
    if (stories.length !== track.stories.length || new Set(stories).size !== stories.length || !stories.every((id) => track.stories.includes(id))) return refused(400, `Name each story of the track once: ${track.stories.join(" ")}`);
    return { plan: { ...plan, tracks: plan.tracks.map((one) => (one === track ? { ...one, stories } : one)) }, said: said(active, track, `reordered, ${count(stories.length)}`) };
  },
  move({ words: [ref, to], first, before }, plan, list) {
    const id = Number(ref);
    const active = activeOf(plan);
    const home = pick(active, to);
    if (!home) return unknown(to);
    const next = active.map((track) => ({ ...track, stories: track.stories.filter((one) => one !== id) }));
    const target = next[active.indexOf(home)];
    const at = first ? 0 : before === undefined ? target.stories.length : target.stories.indexOf(Number(before));
    if (at < 0) return refused(400, `#${before} is not another story of track ${home.id}`);
    target.stories.splice(at, 0, id);
    const problem = placeProblem(list, next, target, [id]);
    if (problem) return refused(409, problem);
    return { plan: { ...plan, tracks: [...next, ...plan.tracks.filter((one) => one.retiredAt)] }, said: said(next, target, `#${id} moved in, ${count(target.stories.length)}`), noted: [[id, `Moved to track ${target.id}`]] };
  },
  remove({ words: [ref] }, plan) {
    const id = Number(ref);
    const active = activeOf(plan);
    const track = active.find((one) => one.stories.includes(id));
    if (!track) return refused(409, `#${ref} is in no track`);
    const next = { ...track, stories: track.stories.filter((one) => one !== id) };
    return { plan: { ...plan, tracks: plan.tracks.map((one) => (one === track ? next : one)) }, said: said(active, track, `#${id} removed, ${count(next.stories.length)}`), noted: [[id, `Removed from track ${track.id}`]] };
  },
  retire({ words: [ref], now }, plan) {
    const active = activeOf(plan);
    const track = pick(active, ref);
    if (!track) return unknown(ref);
    let n = 1;
    while (plan.tracks.some((one) => one.id === `${track.id}-r${n}`)) n += 1;
    const gone = { ...track, id: `${track.id}-r${n}`, stories: [], retiredAt: iso(now) };
    const retired = [...plan.tracks.filter((one) => one.retiredAt), gone].sort((a, b) => String(a.retiredAt).localeCompare(String(b.retiredAt))).slice(-MAX.retired);
    return { plan: { ...plan, tracks: [...active.filter((one) => one !== track), ...retired] }, said: said(active, track, "retired") };
  },
};

/** The verbs of `story status need` */
const NEEDS = {
  add({ words: [text = ""], story, now }, plan, list) {
    const bad = lineProblem("note", text.trim(), MAX.text);
    if (bad) return refused(400, bad);
    if (plan.needs.length >= MAX.needs) return refused(409, `${MAX.needs} notes are open: trickster story status need done <n>`);
    if (story !== undefined && !list.items.some((one) => one.id === Number(story))) return refused(404, `No story #${story}`);
    const n = Math.max(0, ...plan.needs.map((one) => Number(one.n) || 0)) + 1;
    return { plan: { ...plan, needs: [...plan.needs, { n, text: text.trim(), story: story === undefined ? null : Number(story), by: "claude", at: iso(now) }] }, said: `Note ${n} added to Needs you` };
  },
  done({ words: [ref] }, plan) {
    const needs = plan.needs.filter((one) => String(one.n) !== ref);
    if (needs.length === plan.needs.length) return refused(404, `No note ${ref ?? ""}: trickster story status --json lists them`);
    return { plan: { ...plan, needs }, said: `Note ${ref} done` };
  },
};

module.exports = { fold, planOf, MAX, readPlan, localFacts, activeOf, cleanTracks, doneLines, fillAccepted, write, lineProblem, VERBS, NEEDS };
