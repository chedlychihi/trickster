// One state per signature change, shared by requests and streams; writes drop it before and after the action.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const FILES = ["stories.json", "facts.jsonl", "agents-active.json", "background.json", "view.json", "runs.jsonl"]; // in the state folder
const ROOT_FILES = ["trickster.config.json", path.join(".git", "config"), path.join(".git", "HEAD")]; // the mode (git config), the profile (config), the branch
const FOLDERS = ["checks", "codex", "cards", "handoffs"]; // name, size and time of each record
const GAP_MS = 1000; // at most one rebuild per gap: a request inside it gets the kept state, the live timer rebuilds after it
const MAX_AGE_MS = 60000; // a clock-driven display (an agent gone quiet, a snooze that ended) shows within a minute; a request rebuilds past it (no timer ran)

const stamp = (file) => { try { const one = fs.statSync(file); return `${one.size}:${one.mtimeMs}`; } catch { return "-"; } };

function signature(root, dir, config) {
  const parts = [...FILES.map((name) => stamp(path.join(dir, name))), ...ROOT_FILES.map((name) => stamp(path.join(root, name)))];
  parts.push(require("../story/agent-pulse").rowsOf(dir).map((row) => row.id).join(",")); // a transcript notice changes no state file
  for (const folder of FOLDERS) {
    let names = [];
    try { names = fs.readdirSync(path.join(dir, folder)).filter((name) => /\.(json|md|stop)$/.test(name)); } catch (error) { if (error.code !== "ENOENT") throw error; } // no records yet
    parts.push(folder, ...names.map((name) => `${name}=${stamp(path.join(dir, folder, name))}`));
  }
  // a queued merge and a branch that moved change what a story's record says (#965)
  const { commonDir, mergeQueue, headsSignature } = require("./branch-heads");
  const git = commonDir(root);
  if (git) {
    parts.push(stamp(path.join(git, "trickster", "merge")), ...mergeQueue(git), headsSignature(root));
  }
  if (config) { // no config: the state files only (the status band keeps its story model by them)
    try { parts.push(JSON.stringify(require("./reports").listReports(root, config))); }
    catch (error) { parts.push(`reports-error:${error.message}`); }
  }
  return parts.join("|");
}

function createStateCache({ root, build, now = Date.now, gapMs = GAP_MS }) {
  let entry = null;
  return {
    /** { state, drawn: Map, prs }: the kept one. A change shows after the gap, when the timer (`timer: true`) rebuilds; gapMs 0: any
     * changed request rebuilds (tests). The first read, and the one after drop(), build. */
    get({ timer = false } = {}) {
      const at = now();
      if (entry) {
        const age = at - entry.at;
        const due = timer || gapMs === 0 ? age >= gapMs && signature(root, entry.state.store.dir, entry.state.config) !== entry.sig : false;
        if (!due && age <= MAX_AGE_MS) return entry;
      }
      const dir = entry?.state.store.dir;
      const before = dir ? signature(root, dir, entry.state.config) : null; // taken before the build: a write during it shows as a change next time
      const state = build();
      entry = { at, sig: before ?? signature(root, state.store.dir, state.config), state, drawn: new Map(), prs: undefined };
      return entry;
    },
    drop() { entry = null; },
  };
}

/** The version of the files the pages read, from their stamps (never their contents), once per drawn state */
function versionIn(state) {
  if (!state.drawn.has("version")) state.drawn.set("version", crypto.createHash("sha256").update(signature(state.root, state.store.dir, null)).digest("hex"));
  return state.drawn.get("version");
}

/** The story, fact, agent, view, run and plan files only: what `plan` and `numbers` follow, never the checks folder (#947 value 6) */
const filesSignature = (dir) => FILES.map((name) => stamp(path.join(dir, name))).join("|");

module.exports = { GAP_MS, createStateCache, versionIn, signature, filesSignature };
