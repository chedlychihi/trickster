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

function readState(trust, dir) {
  const raw = read(path.join(trust, "profile.json"), {});
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("profile.json must hold an object");
  const stories = { ...raw.stories };
  if (Object.keys(stories).length) {
    const merged = mergedStories(dir);
    for (const id of Object.keys(stories)) if (merged.has(Number(id))) delete stories[id];
  }
  return { ...(raw.clone != null ? { clone: raw.clone } : {}), stories };
}

const storyOf = (dir, id) => read(path.join(dir, "stories.json"), {})?.items?.find((item) => item.id === Number(id));

/** An override ends on a `merged` fact only, never on stories.json alone (#677 P7). */
function mergedStories(dir) {
  const merged = new Set();
  const clone = read(path.join(dir, "clone.json"), {})?.cloneId;
  const { parseRef } = require("../story/clone");
  for (const fact of require("../story/facts").readFacts(path.join(dir, "facts.jsonl")).facts) {
    const ref = parseRef(fact.story);
    if (fact.kind === "merged" && ref && (!ref.clone || ref.clone === clone)) merged.add(ref.id);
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
 * `files` the diff (null: unread), `story` the story item or null. → { name, source, why, knobs, file? }
 */
function profileAt(ctx, { config, story = null, files }) {
  const { DEFAULTS } = require("./config-profiles");
  const table = config ? config.prGate.profiles : DEFAULTS;
  const file = config && files ? require("../story/route").riskyHit(files, config, ctx.root) : null;
  const force = !config ? "forced: base not read" : !files ? "forced: diff not read" : story?.route?.path === "risky" ? "risky route" : file ? `forced: ${file}` : null;
  const chosen = current(table.default, readState(ctx.trust, ctx.state), story?.id);
  const done = force && chosen.name !== "strict" ? { name: "strict", source: "forced" } : chosen;
  return { ...done, why: done.source === "forced" ? force : done.source, knobs: table[done.name], ...(file && done.source === "forced" ? { file } : {}) };
}

/** Claude Code's Allow prompt proves owner consent. Lock and replace trust state, logging facts in the state folder. */
function change(trust, { dir, table, name, story = null, clear = false, agent, ci, now = Date.now, warn = console.error }) {
  if (agent && (clear || name !== "strict")) throw new Error("only the owner chooses a profile; an agent may only print or choose strict");
  if (!clear) rank(name);
  const base = table.default, file = path.join(trust, "profile.json");
  return withLock(file, () => {
    const at = typeof now === "function" ? now() : now;
    const state = readState(trust, dir), from = current(base, state, story, warn);
    if (story != null && !clear && mergedStories(dir).has(Number(story))) throw new Error(`story ${story} has merged; its profile override has ended`);
    const next = structuredClone(state), by = agent || "owner";
    if (story != null) {
      if (clear) delete next.stories[story];
      else next.stories[story] = { profile: name, at: new Date(at).toISOString(), by };
    } else if (clear) delete next.clone;
    else next.clone = name;
    const to = current(base, next, story, warn);
    if (table[to.name].local === "none" && ci === "local") throw new Error(`profile ${to.name} is refused with prGate.ci: "local": choose a profile with local affected or full for a real local test run`);
    writeJson(file, next);
    if (from.name !== to.name) require("../story/facts").appendFact(path.join(dir, "facts.jsonl"), {
      kind: "profile-set", story, by, data: { by, from: from.name, to: to.name },
    }, at);
    return { from, to };
  });
}

module.exports = { profileAt, effective, stricter, readState, storyOf, current, change };
