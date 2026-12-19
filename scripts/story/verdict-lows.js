// Reviewer lows (#1008): validate before judging; find/create, dedupe and append under one story-store lock after it.
const path = require("node:path");
const S = require("./stories");
const Notes = require("./list-notes");
const Tracks = require("./tracks");

const FORM = '--low "<file>: <text>" (one line, repo-relative forward-slash path without spaces or ..; at most 10 lows, 200 characters each)';

function validate(lows) {
  if (lows.length > 10) return { error: FORM };
  const clean = [];
  for (const raw of lows) {
    if (typeof raw !== "string" || /[\r\n\u2028\u2029]/.test(raw)) return { error: FORM };
    const text = raw.replace(/[\p{Cc}\p{Cf}]/gu, "").trim();
    const match = /^([^\s:\\]+): (\S.*)$/u.exec(text);
    const file = match?.[1];
    if (!file || file.startsWith("/") || file.split("/").some((part) => !part || part === ".." || part === ".") || [...text].length > 200) return { error: FORM };
    clean.push(text);
  }
  return { lows: clean };
}

function fileLows(store, id, lows, { by = "claude" } = {}) {
  if (!lows.length) return {};
  return store.change((list) => {
    // Read the current text, not a saved hash or the original verdict: a manual edit keeps its note number.
    const seen = new Set(list.items.filter(Notes.isPunch).flatMap((item) => Notes.openNotes(item).map((note) => note.text)));
    const missing = [...new Set(lows)].filter((text) => !seen.has(text));
    if (!missing.length) return {};
    const found = S.find(list, id);
    if (found.error) return found;
    const plan = Tracks.readPlan(store.dir);
    if (plan.unreadable) throw plan.stateError;
    if (plan.version > 1) return { error: "plan.json was written by a newer trickster" };
    const active = Tracks.cleanTracks(Tracks.activeOf(plan), list, Tracks.localFacts(store));
    const trackOf = (ref) => active.find((one) => one.stories.includes(ref));
    let track = trackOf(id) || trackOf(found.item.parent) || active.find((one) => one.id === "general");
    let madeTrack = false;
    if (!track && active.length < 9) {
      track = { id: "general", name: "General", direction: "Stories with no other track", stories: [], retiredAt: null };
      madeTrack = true;
    }
    const now = store.now(), options = { by: "claude", now, kinds: store.kinds, config: store.config };
    let result = Notes.punchList(list, { title: `Punch list: ${track?.name || "General"}`, details: "Reviewer lows, one note per file and text." }, options,
      { track, tracks: active, skip: (item) => item.title === "Punch list: tests" && /slow and flaky/i.test(item.details) });
    if (result.error) return result;
    for (const text of missing) {
      result = S.withItem(result.list, result.item.id, (item) => require("./management").logEntry(item, "note", text,
        { by, now, fields: { files: [text.slice(0, text.indexOf(": "))], from: id } }), { now });
      if (result.error) return result;
    }
    // Like tracks.write, plan.json is written while holding the story lock. A crash before the list save leaves
    // a dangling placement, cleaned by the next lookup. A full track keeps every note on an unplaced story.
    if (track && track.stories.length < 60 && !track.stories.includes(result.item.id)) {
      const placed = { ...track, stories: [...track.stories, result.item.id] };
      const tracks = madeTrack ? [...plan.tracks, placed] : plan.tracks.map((one) => one.id === track.id && !one.retiredAt ? placed : one);
      require("../lib/artifacts").writeJson(path.join(store.dir, "plan.json"), { ...plan, tracks });
    }
    return result;
  });
}

module.exports = { validate, fileLows, FORM };
