// `trickster doctor --restore` (spec "Created / changed", journey state 3): the story list rebuilt from the facts log
// (each `added` fact a story, the later facts its stage) and the merged PRs on GitHub (a merged PR of this clone's
// story with no fact left becomes a Done story). Never over a list that holds
// stories; a damaged list (no valid JSON) only when no copy of it reads (else `story restore`, cli-moves.js). The clone's letter comes from <state>/clone.json, else --clone (the whole state folder deleted).
// Tests: test/lib/state.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { writeJson, withLock } = require("../lib/artifacts");
const { readState } = require("../lib/state-read");
const { newestCopy } = require("./copies");
const { openStore } = require("./store");
const { flagsOf } = require("./stages");
const { FORMAT, emptyList, normalize } = require("./stories");
const { parseRef, refIn, titleWithoutRef } = require("./clone");
const Facts = require("./facts");
const Archive = require("./archive");
const OneList = require("./one-list");
const { tick, closedPrs } = require("./watcher");
const { iso } = require("./text");

/** A copy older than the three things, or than format 28 (#1492), is converted as the update does it (#1192) */
function converted(store, list) {
  const Three = require("./three-things-migration");
  const out = list.version < Three.VERSION ? Three.convert(list, Three.contextOf(store.dir, list, store.root)) : list;
  require("./migrate-planning").convert(out, store.now()); // format 28 keeps the list's version, so it is always run
  return out;
}

/**
 * The copy without the "still to do" lines that `current` already holds as an idea the copy lacks, ended ones too, so a restore
 * files none twice (#1492). The idea is known by what the conversion writes: by claude, its track or none, and its text, an
 * archived one's from the archive in `dir`; with no text left to read (archive file gone, details emptied), its title.
 */
function unfiled(copy, current, dir) {
  const known = new Set(copy.items.map((item) => item.id));
  const made = current.items.filter((item) => item.by === "claude" && !known.has(item.id))
    .map((item) => ({ title: item.title, track: item.track, text: item.archived ? Archive.lineOf(dir, item)?.details : item.details }));
  const filed = (line, track) => {
    const wrote = require("./inbox").idea(emptyList(), line.text, { by: "claude" }).item;
    const at = made.findIndex((item) => (item.text ? item.text === wrote?.details : item.title === wrote?.title) && (!item.track || item.track === track));
    if (at >= 0) made.splice(at, 1); // one idea answers for one line
    return at >= 0;
  };
  return { ...copy, tracks: copy.tracks?.map((track) => ({ ...track, todo: (track.todo || []).filter((line) => !filed(line, track.id)) })) };
}

/** A done story with a line in the archive is marked archived again; what the replay rebuilt beyond it stays on the row */
function markArchived(store) {
  const held = Archive.lines(store.dir);
  if (!held.size) return {};
  return store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => {
    const line = item.stage === "done" && held.get(item.id);
    if (!line) return item;
    const add = Archive.additions(line.value, item);
    const known = new Set((line.value.steps || []).map((step) => step.id)); // a step rebuilt from a fact is shorter than the archived one
    const texts = { details: line.value.details || "", log: line.value.log || [], steps: line.value.steps || [] };
    return { ...Archive.rowFor(item, texts, { at: line.value.at, from: line.from, bytes: line.bytes }), details: add.details, log: add.log, steps: add.steps.filter((step) => !known.has(step.id)) };
  }) } }));
}

/** The list is there and is no valid JSON */
function damaged(file) {
  try { readState(file, null); return false; } catch (error) { if (error.cause instanceof SyntaxError) return true; throw error; }
}

/** Under the list's lock, still damaged: its bytes copied aside (never moved: a missing list reads as an empty one), build() renamed over it */
function replaceDamaged(store, build) {
  try {
    return withLock(store.file, () => {
      if (!damaged(store.file)) return { status: 409, error: `${store.file} reads again: nothing restored` };
      const list = build();
      fs.copyFileSync(store.file, path.join(store.dir, `stories.damaged-${new Date(store.now()).toISOString().replace(/[:.]/g, "-")}.json`), fs.constants.COPYFILE_EXCL);
      writeJson(store.file, list, { flush: true });
      return { status: 200, list };
    });
  } catch (error) {
    if (/ is locked[: ]/.test(error.message)) return { status: 423, error: error.message };
    throw error;
  }
}

const ownRef = (ref, letter) => ref && (!ref.clone || ref.clone === letter);

/** A story deleted or merged into another stays gone (its last removed / merged-into fact after its added one) */
function goneIds(facts, letter) {
  const gone = new Set();
  for (const fact of facts) {
    const ref = parseRef(fact.story);
    if (!ownRef(ref, letter)) continue;
    if (["removed", "merged-into"].includes(fact.kind)) gone.add(ref.id);
    if (fact.kind === "added") gone.delete(ref.id);
  }
  return gone;
}

/** The stories the facts log knows as added that `list` lacks, pushed onto it */
function addBack(list, facts, { letter, gone, now }) {
  for (const fact of facts.filter((one) => one.kind === "added")) {
    const ref = parseRef(fact.story);
    if (!ownRef(ref, letter) || gone.has(ref.id) || list.items.some((item) => item.id === ref.id)) continue;
    const at = fact.ts || iso(now);
    const fields = Object.fromEntries(["doneWhen", "ext"].filter((key) => fact.data[key] !== undefined).map((key) => [key, fact.data[key]]));
    list.items.push({ id: ref.id, title: fact.data.title, details: fact.data.details || "", kind: fact.data.kind, ...fields, ...flagsOf(fact.data.stage, { at, by: fact.by }), by: fact.by, addedAt: at, updatedAt: at, touchedAt: at, steps: [] });
  }
}

/** A damaged list replaced by a checked copy, plus the stories added after it (#1189); the caller reconciles */
function restoreDamaged(store, copy) {
  return replaceDamaged(store, () => {
    const { facts } = Facts.readFacts(store.factsFile);
    const letter = store.clone(), gone = goneIds(facts, letter);
    const read = normalize(copy, { kinds: store.kinds });
    // an open "still to do" line becomes an idea: its id is past every id the facts name
    read.next = Math.max(read.next, ...facts.map((fact) => parseRef(fact.story)).filter((ref) => ownRef(ref, letter)).map((ref) => ref.id + 1));
    const list = converted(store, read);
    list.items = list.items.filter((item) => !gone.has(item.id));
    const added = { ...list, items: [...list.items] };
    addBack(added, facts, { letter, gone, now: store.now() });
    return OneList.settle(list, added).list; // this write skips the store: the added stories take their places here (#1191)
  });
}

function restore(root, { clone, env = process.env, now = Date.now } = {}) {
  if (env.TRICKSTER_AGENT) return { status: 403, error: "refused for a subagent: only the main conversation restores the list" };
  const store = openStore(root, { now });
  const broken = damaged(store.file);
  const copy = broken && newestCopy(store.dir, FORMAT);
  if (copy) return { status: 409, error: `${store.file} is damaged and a copy of it reads: run trickster story restore ${copy}` };
  const held = broken ? 0 : store.read().items.length;
  if (held) return { status: 409, error: `${store.file} already holds ${held} stories: nothing restored (move it aside first to rebuild it)` };
  // a damaged list of a clone that never had a letter (no fact names one) needs none
  if (!store.clone() && (clone || !broken || Facts.readFacts(store.factsFile).facts.some((one) => parseRef(one.story)?.clone))) {
    if (!clone) return { status: 400, error: "This clone's letter is gone with its state: run doctor --restore --clone <letter> (the letter its PRs and branches carry)" };
    const set = store.setClone(clone);
    if (set.error) return set;
  }
  const letter = store.clone();
  let prs;
  try { prs = closedPrs({ env, cwd: root }); } catch (error) { return { status: 502, error: `GitHub not read: ${error.message}` }; }
  const { facts } = Facts.readFacts(store.factsFile);
  const gone = goneIds(facts, letter);
  if (broken) { // only now, with GitHub read: a failure above leaves the damaged list as it was
    const emptied = replaceDamaged(store, () => ({ ...emptyList(), inboxRepaired: true }));
    if (emptied.error) return emptied;
  }
  const result = store.change(() => {
    const list = { ...emptyList(), inboxRepaired: true }; // the replay applies the Inbox rule itself: no repair after it (#805)
    addBack(list, facts, { letter, gone, now: now() });
    for (const pr of (prs || []).filter((one) => one.state === "MERGED")) {
      const ref = refIn({ title: pr.title, branch: pr.headRefName });
      if (!ownRef(ref, letter) || gone.has(ref.id) || list.items.some((item) => item.id === ref.id)) continue;
      const at = pr.mergedAt || iso(now());
      list.items.push({ id: ref.id, title: titleWithoutRef(pr.title) || `#${ref.id}`, by: "claude", addedAt: at, updatedAt: at, doneAt: at, resolution: { kind: "done", pr: pr.number, by: "watcher", at, merged: true }, link: { pr: pr.number, branch: pr.headRefName || null }, steps: [] });
    }
    list.items.sort((a, b) => a.id - b.id);
    // The "added" facts are history, not new stories: no second line for them (store.change adds one per new id)
    return { status: 200, list: normalize(list, { kinds: store.kinds }), restoring: true };
  });
  if (result.error) return result;
  store.reconcile();
  // #1192: the replay of old facts gives stories, never main stories
  const flat = store.change((list) => ({ status: 200, list: { ...list, items: list.items.map(({ parent, level, ...item }) => ({ ...item, level: "story" })) }, restoring: true }));
  if (flat.error) return flat;
  const watched = tick(store, { env, cwd: root });
  if (watched.error) return watched;
  const marked = markArchived(store);
  if (marked.error) return marked;
  const list = store.read();
  const merged = list.items.filter((item) => item.closedBy?.by === "merge").length;
  return { status: 200, stories: list.items.length, merged };
}

module.exports = { restore, damaged, restoreDamaged, converted, unfiled };
