// Clone and story check-profile choices (#641 b1) and the one rule every gate reads them by, profileAt (#677 P1).
const fs = require("node:fs");
const path = require("node:path");
const { withLock, writeJson } = require("./artifacts");
const { NAMES } = require("./config-profiles");

function rank(name) {
  if (!NAMES.includes(name)) throw new Error(`unknown profile ${JSON.stringify(name)}; choose ${NAMES.join(", ")}`);
  return NAMES.indexOf(name);
}
const stricter = (a, b) => (rank(a) >= rank(b) ? a : b);

/** Story, else clone, else default; forced can only raise the chosen profile. */
function effective({ default: base, clone, story, forced }) {
  for (const name of [base, clone, story, forced]) if (name != null) rank(name);
  const source = story != null ? "story" : clone != null ? "clone" : "default";
  const name = story ?? clone ?? base;
  return forced != null && rank(forced) > rank(name) ? { name: forced, source: "forced" } : { name, source };
}

/** Plain reads never move or repair a file: even a refused command leaves every saved byte alone. */
function read(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw new Error(`${path.basename(file)}: ${error.message}`);
  }
}

/** The knob overrides of one scope; an unknown key or value (a hand edit) counts as unset and is reported */
function knobsOf(raw, where, warn) {
  const out = {};
  for (const [key, value] of Object.entries(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {})) {
    if (key === "proof" && require("../ship/proof").MODES.includes(value)) out.proof = value;
    else if (key === "parallel" && typeof value === "boolean") out.parallel = value;
    else warn(`profile.json: unknown ${where} ${key} ${JSON.stringify(value)}; counted as unset`);
  }
  return out;
}
/** The knob overrides in force: the story's over the clone's */
const overridesOf = (state, story) => ({ ...state.knobs, ...(story != null ? state.stories[story]?.knobs : null) });

function readState(trust, dir, warn = console.error) {
  const raw = read(path.join(trust, "profile.json"), {});
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("profile.json must hold an object");
  const stories = { ...raw.stories };
  for (const [id, one] of Object.entries(stories)) if (one && one.knobs !== undefined) stories[id] = { ...one, knobs: knobsOf(one.knobs, `story ${id}`, warn) };
  if (Object.keys(stories).length) {
    const merged = mergedStories(dir);
    for (const id of Object.keys(stories)) if (merged.has(Number(id))) delete stories[id];
  }
  return { ...(raw.clone != null ? { clone: raw.clone } : {}), knobs: knobsOf(raw.knobs, "clone", warn), stories };
}

const storyOf = (dir, id) => read(path.join(dir, "stories.json"), {})?.items?.find((item) => item.id === Number(id));

/** An override ends on a `merged` fact only, never on stories.json alone (#677 P7). */
function mergedStories(dir) {
  const merged = new Set();
  const clone = read(path.join(dir, "clone.json"), {})?.cloneId;
  const { parseRef } = require("../story/clone");
  for (const fact of require("../story/facts").readFacts(path.join(dir, "facts.jsonl")).facts) {
    const ref = parseRef(fact.story);
    if (require("../story/facts").isWork(fact) && ref && (!ref.clone || ref.clone === clone)) merged.add(ref.id);
  }
  return merged;
}

/** Hand edits naming an unknown profile count as the default and are reported. */
function current(base, state, story, warn = console.error) {
  const chosen = story != null ? state.stories[story]?.profile ?? state.clone : state.clone;
  if (chosen != null && !NAMES.includes(chosen)) {
    warn(`profile.json: unknown profile ${JSON.stringify(chosen)}; using default ${base}`);
    return effective({ default: base });
  }
  return effective({ default: base, clone: NAMES.includes(state.clone) ? state.clone : null, story: story == null ? null : state.stories[story]?.profile });
}

/**
 * The profile a gate applies (#677 P1 to P5): the story's choice, else the clone's, else the base's default; a risky route,
 * a risky file in the diff, an unread diff or an unread base only raise it to strict. `config` is the base's (null: unread),
 * `files` the diff (null: unread), `settings`: the settings file's
 * change is ordinary (#1265; a caller with names only leaves it out: risky), `story` the story item or null. → { name, source, why, knobs, file? }
 */
function profileAt(ctx, { config, story = null, files, settings = false }) {
  const { DEFAULTS } = require("./config-profiles");
  const table = config ? config.prGate.profiles : DEFAULTS;
  const file = config && files ? require("../story/route").riskyHit(files, config, ctx.root, { settings }) : null;
  const force = !config ? "forced: base not read" : !files ? "forced: diff not read" : story?.route?.path === "risky" ? "risky route" : file ? `forced: ${file}` : null;
  const state = readState(ctx.trust, ctx.state), chosen = current(table.default, state, story?.id);
  const done = force && chosen.name !== "strict" ? { name: "strict", source: "forced" } : chosen;
  const shape = require("../ship/proof").settle({ gate: config?.prGate, table, chosen: chosen.name, done: done.name, forced: !!force,
    workflow: files?.some((one) => /^\.github\/workflows\//i.test(one)), overrides: overridesOf(state, story?.id) });
  return { ...done, why: done.source === "forced" ? force : done.source, knobs: table[done.name], ...shape, ...(file && done.source === "forced" ? { file } : {}) };
}

/** Claude Code's Allow prompt proves owner consent. Lock and replace trust state, logging facts in the state folder. */
function change(trust, { dir, table, name, story = null, clear = false, set = {}, unset = [], agent, now = Date.now, warn = console.error }) {
  const knobs = Object.keys(set).length > 0 || unset.length > 0;
  for (const [key, value] of Object.entries(set)) {
    if (!(key === "proof" && require("../ship/proof").MODES.includes(value)) && !(key === "parallel" && typeof value === "boolean")) throw new Error(`unknown profile knob ${key}: ${JSON.stringify(value)}`);
  }
  if (unset.some((key) => !["proof", "parallel"].includes(key))) throw new Error("unknown profile knob to clear");
  if (agent && (clear || knobs || name !== "strict")) throw new Error("only the owner chooses a profile or its proof and shape; an agent may only print or choose strict");
  if (name != null) rank(name);
  else if (!clear && !knobs) throw new Error("nothing to change: give a profile name, --proof, --ci-parallel or --clear");
  const base = table.default, file = path.join(trust, "profile.json");
  return withLock(file, () => {
    const at = typeof now === "function" ? now() : now;
    const state = readState(trust, dir, warn), from = current(base, state, story, warn);
    if (story != null && !clear && mergedStories(dir).has(Number(story))) throw new Error(`story ${story} has merged; its profile override has ended`);
    const next = structuredClone(state), by = agent || "owner";
    const scope = story != null ? { ...next.stories[story] } : { ...(next.clone != null ? { profile: next.clone } : {}), knobs: next.knobs };
    scope.knobs = { ...scope.knobs };
    if (clear && !unset.length) { delete scope.profile; scope.knobs = {}; }
    else if (clear) for (const key of unset) delete scope.knobs[key];
    else { if (name != null) scope.profile = name; Object.assign(scope.knobs, set); }
    if (!Object.keys(scope.knobs).length) delete scope.knobs;
    if (story != null) {
      if (scope.profile == null && !scope.knobs) delete next.stories[story];
      else next.stories[story] = { ...scope, at: new Date(at).toISOString(), by };
    } else {
      delete next.clone; delete next.knobs;
      if (scope.profile != null) next.clone = scope.profile;
      if (scope.knobs) next.knobs = scope.knobs;
    }
    const to = current(base, next, story, warn);
    const scoped = (one) => JSON.stringify(story != null ? one.stories[story]?.knobs ?? {} : one.knobs ?? {});
    writeJson(file, next);
    if (from.name !== to.name || scoped(state) !== scoped(next)) require("../story/facts").appendFact(path.join(dir, "facts.jsonl"), {
      kind: "profile-set", story, by, data: { by, from: from.name, to: to.name, knobs: JSON.parse(scoped(next)) },
    }, at);
    return { from, to, kept: !clear && name != null && Object.keys(JSON.parse(scoped(next))).length > 0 };
  });
}

module.exports = { profileAt, effective, stricter, readState, storyOf, current, change, overridesOf };
