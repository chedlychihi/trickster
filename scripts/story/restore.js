// `trickster doctor --restore` (spec "Created / changed", journey state 3): the story list rebuilt from the facts log
// (each `added` fact a story, the later facts its stage) and the merged PRs on GitHub (a merged PR of this clone's
// story with no fact left becomes a Done story; the other clone's become foreign stories). Never over a list that holds
// stories. The clone's letter comes from <state>/clone.json, else --clone (the whole state folder deleted).
// Tests: test/journeys/state.test.js.
const { openStore } = require("./store");
const { flagsOf } = require("./stages");
const { emptyList, normalize } = require("./stories");
const { parseRef, refIn, titleWithoutRef } = require("./clone");
const Facts = require("./facts");
const { tick, closedPrs } = require("./watcher");
const { iso } = require("./text");

function restore(root, { clone, env = process.env, now = Date.now } = {}) {
  const store = openStore(root, { now });
  const held = store.read().items.length;
  if (held) return { status: 409, error: `${store.file} already holds ${held} stories: nothing restored (move it aside first to rebuild it)` };
  if (!store.clone()) {
    if (!clone) return { status: 400, error: "This clone's letter is gone with its state: run doctor --restore --clone <letter> (the letter its PRs and branches carry)" };
    const set = store.setClone(clone);
    if (set.error) return set;
  }
  const letter = store.clone();
  let prs;
  try { prs = closedPrs({ env, cwd: root }); } catch (error) { return { status: 502, error: `GitHub not read: ${error.message}` }; }
  const { facts } = Facts.readFacts(store.factsFile);
  const own = (ref) => ref && (!ref.clone || ref.clone === letter);
  // A story deleted or merged into another stays gone (its last removed / merged-into fact after its added one)
  const gone = new Set();
  for (const fact of facts) {
    const ref = parseRef(fact.story);
    if (!own(ref)) continue;
    if (["removed", "merged-into"].includes(fact.kind)) gone.add(ref.id);
    if (fact.kind === "added") gone.delete(ref.id);
  }
  const result = store.change(() => {
    const list = { ...emptyList(), inboxRepaired: true }; // the replay applies the Inbox rule itself: no repair after it (#805)
    for (const fact of facts.filter((one) => one.kind === "added")) {
      const ref = parseRef(fact.story);
      if (!own(ref) || gone.has(ref.id) || list.items.some((item) => item.id === ref.id)) continue;
      const at = fact.ts || iso(now());
      const fields = Object.fromEntries(["level", "milestone", "doneWhen", "parent", "ext"].filter((key) => fact.data[key] !== undefined).map((key) => [key, fact.data[key]]));
      list.items.push({ id: ref.id, title: fact.data.title, details: fact.data.details || "", kind: fact.data.kind, ...fields, ...flagsOf(fact.data.stage, { at, by: fact.by }), by: fact.by, addedAt: at, updatedAt: at, touchedAt: at, steps: [] });
    }
    for (const pr of (prs || []).filter((one) => one.state === "MERGED")) {
      const ref = refIn({ title: pr.title, branch: pr.headRefName });
      if (!own(ref) || gone.has(ref.id) || list.items.some((item) => item.id === ref.id)) continue;
      const at = pr.mergedAt || iso(now());
      list.items.push({ id: ref.id, title: titleWithoutRef(pr.title) || `#${ref.id}`, by: "claude", addedAt: at, updatedAt: at, doneAt: at, resolution: { kind: "done", pr: pr.number, by: "watcher", at, merged: true }, link: { pr: pr.number, branch: pr.headRefName || null }, steps: [] });
    }
    list.items.sort((a, b) => a.id - b.id);
    // The "added" facts are history, not new stories: no second line for them (store.change adds one per new id)
    return { status: 200, list: normalize(list, { kinds: store.kinds }), restoring: true };
  });
  if (result.error) return result;
  store.reconcile();
  const watched = tick(store, { env, cwd: root });
  if (watched.error) return watched;
  const list = store.read();
  const merged = list.items.filter((item) => item.closedBy?.by === "merge").length;
  return { status: 200, stories: list.items.length, merged, foreign: list.foreign.length };
}

module.exports = { restore };
