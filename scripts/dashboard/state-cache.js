// The dashboard's one state per change (docs/specs/dashboard-speed.md, values 1-3): the last `build()` result is kept, with
// the parts drawn from it (`drawn`, a Map the drawers fill), while size and modified time of the files the pages read are
// unchanged. A POST calls `drop()`. Memory only. Tests: test/dashboard-speed-cache.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { versionOf } = require("./data");

const FILES = ["stories.json", "facts.jsonl", "agents-active.json", "view.json"]; // in the state folder
const ROOT_FILES = ["trickster.config.json", path.join(".git", "config"), path.join(".git", "HEAD")]; // the mode (git config), the profile (config), the branch
const FOLDERS = ["checks", "codex", "cards", "handoffs"]; // name, size and time of each record
const MAX_AGE_MS = 60000; // a clock-driven display (an agent gone quiet, a snooze that ended) shows within a minute

const stamp = (file) => { try { const one = fs.statSync(file); return `${one.size}:${one.mtimeMs}`; } catch { return "-"; } };

function signature(root, dir) {
  const parts = [...FILES.map((name) => stamp(path.join(dir, name))), ...ROOT_FILES.map((name) => stamp(path.join(root, name)))];
  for (const folder of FOLDERS) {
    let names = [];
    try { names = fs.readdirSync(path.join(dir, folder)).filter((name) => /\.(json|md)$/.test(name)); } catch { /* No records yet. */ }
    parts.push(folder, ...names.map((name) => `${name}=${stamp(path.join(dir, folder, name))}`));
  }
  return parts.join("|");
}

function createStateCache({ root, build, now = Date.now }) {
  let entry = null;
  return {
    /** { state, drawn: Map, prs }: the kept one while nothing changed */
    get() {
      const at = now();
      if (entry && at - entry.at <= MAX_AGE_MS && signature(root, entry.state.store.dir) === entry.sig) return entry;
      const dir = entry?.state.store.dir;
      const before = dir ? signature(root, dir) : null; // taken before the build: a write during it shows as a change next time
      const state = build();
      entry = { at, sig: before ?? signature(root, state.store.dir), state, drawn: new Map(), prs: undefined };
      return entry;
    },
    drop() { entry = null; },
  };
}

/** The version of the files the pages read, once per drawn state */
function versionIn(state) {
  if (!state.drawn.has("version")) state.drawn.set("version", versionOf(state.store.dir));
  return state.drawn.get("version");
}

module.exports = { createStateCache, versionIn };
