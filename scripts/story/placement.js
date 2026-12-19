// #1005: the one placement rule, shared by every story-store filing, batch filing and format-18 migration.
const path = require("node:path");
const { readState } = require("../lib/state-read");
const { writeJson } = require("../lib/artifacts");
const T = require("./tracks");
const { refused, oneLine } = require("./text");

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const closed = (item) => item.stage === "done" || item.doneAt || item.resolution;
const planFile = (dir) => path.join(dir, "plan.json");
const rawPlan = (dir) => ({ version: 1, tracks: [], needs: [], ...readState(planFile(dir), {}) });
const trackList = (active) => active.map((one) => `${one.id} (${oneLine(one.name, 60)})`).join(", ");

function matches(item, entry) {
  const words = new Set(String(item.title).toLowerCase().match(/[\p{L}\p{N}_]+/gu) || []);
  if ((entry.words || []).some((word) => words.has(word.toLowerCase()))) return true;
  const tokens = `${item.title}\n${item.details || ""}`.replace(/\\/g, "/").match(/[\p{L}\p{N}_.@-]+(?:\/[\p{L}\p{N}_.@-]+)*/gu) || [];
  const files = tokens.map((file) => file.replace(/^\.\//, "").replace(/\.+$/, ""))
    .filter((file) => /[/.]/.test(file) || (entry.paths || []).includes(file));
  return files.some((file) => (entry.paths || []).some((glob) => path.matchesGlob(file, glob)));
}

/** Pure placement: parents first, explicit owner choice, map in track order, then General or refusal.
 * overflow is reserved for migration/batch/punch-list callers; an ordinary filing is refused whole. */
function place(plan, list, ids, { config = {}, agent = true, track, overflow = false, generalOnly = false } = {}) {
  if (plan.unreadable) return { ...refused(409, "plan.json is unreadable: fix or delete it before filing"), stateError: plan.stateError };
  if (plan.version > 1) return refused(409, "plan.json was written by a newer trickster");
  if (agent && track !== undefined) return refused(403, "Agents cannot choose --track: file without it to use the parent, map or General");
  const active = T.activeOf(plan).map((one) => ({ ...one, stories: [...one.stories] }));
  const home = (id) => active.find((one) => one.stories.includes(id));
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const wanted = new Set(ids), seen = new Set(), unfiled = [], lines = [];
  let error;
  const put = (id) => {
    if (seen.has(id) || error) return;
    seen.add(id);
    const item = byId.get(id);
    if (!item || closed(item) || home(id)) return;
    if (wanted.has(item.parent)) put(item.parent);
    if (error) return;
    let target = home(item.parent);
    if (!target && track !== undefined && !agent) {
      target = active.find((one) => one.id === track || one.name === track);
      if (!target) { error = refused(404, `No active track "${track}": ${trackList(active)}`); return; }
    }
    if (!target && !generalOnly) {
      const matched = active.filter((one) => Object.hasOwn(config.tracks || {}, one.id) && matches(item, config.tracks[one.id]));
      target = matched[0];
      if (matched.length > 1) lines.push(`Matched tracks ${trackList(matched)}; chose ${target.id} (track order)`);
    }
    let fallback = false;
    if (!target) {
      if (!agent && !overflow) {
        if (!active.length) return; // projects without tracks keep their existing filing behavior
        error = refused(409, `Choose --track <id|name> before filing. Active tracks: ${trackList(active)}`);
        return;
      }
      fallback = true;
      target = active.find((one) => one.id === "general");
      // Closed stories never fill the catch-all: a merged story leaves it when room is needed.
      if (target && target.stories.length >= T.MAX.stories) target.stories = target.stories.filter((one) => !(byId.has(one) && closed(byId.get(one))));
      if (!target && active.length < T.MAX.tracks) {
        target = { id: "general", name: "General", direction: "Stories with no other track", stories: [], retiredAt: null };
        active.push(target);
      }
    }
    if (!target || target.stories.length >= T.MAX.stories) {
      if (overflow) { unfiled.push(id); return; }
      // A full catch-all never loses a finding: the story is saved without a track.
      if (fallback) { unfiled.push(id); lines.push(target ? `#${id} saved without a track: ${target.name} holds ${T.MAX.stories} open stories` : `#${id} saved without a track: ${T.MAX.tracks} tracks are active`); return; }
      error = refused(409, target ? `Track ${target.name} holds ${T.MAX.stories} stories: remove one first` : `${T.MAX.tracks} tracks are active: retire one first`);
      return;
    }
    target.stories.push(id);
    lines.push(`#${id} filed in track ${oneLine(target.name, 60)} (${target.id})`);
  };
  ids.forEach(put);
  return error || { plan: { ...plan, tracks: [...active, ...plan.tracks.filter((one) => one.retiredAt)] }, unfiled, said: lines.join("\n") };
}

/** Read recovery: a committed placement is authoritative only while plan.json still equals its pre-commit version.
 * Once projected, later owner edits (including removal of a track) always win. */
function recover(plan, receipt) {
  return receipt && same(plan, receipt.before) ? receipt.plan : plan;
}

/** Called under stories.json's lock, after the filing callback and before facts or stories are written. */
function prepare(dir, result, ids, options) {
  const before = rawPlan(dir), current = T.readPlan(dir, { plan: before });
  const placed = place(current, result.list, ids, options);
  if (placed.error) return placed;
  const warning = [result.warning, placed.said].filter(Boolean).join("\n") || undefined;
  // A story saved without a track leaves the plan as it was, and is still said.
  if (same(before, placed.plan)) return { ...result, placementPlan: placed.plan, ...(warning && { warning }) };
  // The revision survives a hand edit that removes a newly created General track, so it cannot resurrect it.
  const plan = { ...placed.plan, placementRevision: (current.placementRevision || 0) + 1 };
  return { ...result, placementPlan: plan, list: { ...result.list, trackPlacement: { before, plan } },
    warning };
}

/** A compatibility projection only: the story and its placement were committed together in stories.json.
 * A failed projection is recovered by readPlan, and retried at the next store write. Never overwrite an owner edit. */
function project(dir, receipt) {
  if (!receipt) return;
  try {
    if (same(rawPlan(dir), receipt.before)) writeJson(planFile(dir), receipt.plan);
  } catch (error) { process.stderr.write(`trickster: plan.json projection pending: ${oneLine(error.message, 160)}\n`); }
}

/** Existing batch stories use the same rule, with capacity overflow returned to the caller. */
function fileBatch(store, ids) {
  let placed;
  const done = T.write(store, (plan, list) => {
    placed = place(plan, list, ids, { config: store.config, overflow: true });
    return placed;
  });
  return { said: done.error ? "" : placed?.said || "", error: done.error ? oneLine(done.error, 160) : "", unfiled: placed?.unfiled || [] };
}

// Part D keeps its chosen track and its overflow policy, while sharing the store's atomic filing.
function punch(result, track, madeTrack) {
  return { ...result, placement: { ids: [result.item.id], agent: madeTrack || !track, track: madeTrack ? undefined : track?.id, overflow: true, generalOnly: true } };
}

// Filing titles are positional text, not story ids. Keep the existing call-log capture and length limits.
function filingText(text) {
  return [...String(text || "").replace(/["'`\\]/g, "").matchAll(/\bstory\s+(?:add|idea|main\s+add)\b[^\n;&|]*/gi)];
}
function matchesCall(cmd, args) {
  const clean = (text) => String(text).replace(/["'`\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 300);
  return cmd.split(" ; ").some((part) => clean(part) === clean(`story ${args.join(" ")}`));
}

module.exports = { place, prepare, project, recover, fileBatch, punch, filingText, matchesCall };
