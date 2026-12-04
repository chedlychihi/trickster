// Clone and story check-profile choices (#641 b1). No gate reads this state yet.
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

function readState(dir) {
  const raw = read(path.join(dir, "profile.json"), {});
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("profile.json must hold an object");
  const stories = { ...raw.stories };
  if (Object.keys(stories).length) {
    const merged = mergedStories(dir);
    for (const id of Object.keys(stories)) if (merged.has(Number(id))) delete stories[id];
  }
  return { ...(raw.clone != null ? { clone: raw.clone } : {}), stories };
}

const storyOf = (dir, id) => read(path.join(dir, "stories.json"), {})?.items?.find((item) => item.id === Number(id));

/** An override ends on merge, including before the story list has reconciled the merge fact. */
function mergedStories(dir) {
  const items = read(path.join(dir, "stories.json"), {})?.items || [];
  const merged = new Set(items.filter((item) => item.resolution?.merged).map((item) => item.id));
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

/** One proof must name this exact scope and profile, and must already have happened within ten minutes. */
function hasProof(dir, profile, story, token, now = Date.now()) {
  if (typeof token === "string" && token && read(path.join(dir, "dashboard.json"), {})?.token === token) return true;
  let text;
  try { text = fs.readFileSync(path.join(dir, "profile-decisions.jsonl"), "utf8"); } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
  return text.split(/\r?\n/).some((line) => {
    let entry;
    try { entry = JSON.parse(line); } catch { return false; } // a torn log line never proves a choice
    const age = now - Date.parse(entry?.at);
    const scope = story == null ? entry?.story == null : entry?.story != null && String(entry.story) === String(story);
    return entry?.type === "decision" && entry.source === "owner" && entry.profile === profile && scope && age >= 0 && age <= 600000;
  });
}

/** Only explicit whole-message owner choices become proof; mentions and questions do not. */
function recordDecision(dir, prompt, now = Date.now()) {
  const match = /^(?:(quick|standard|strict)|profile\s+(quick|standard|strict)(?:\s+for\s+#(\d+))?)$/i.exec(String(prompt).trim());
  if (!match) return false;
  const file = path.join(dir, "profile-decisions.jsonl");
  const entry = { type: "decision", source: "owner", at: new Date(now).toISOString(), profile: (match[1] || match[2]).toLowerCase(), story: match[3] ? Number(match[3]) : null };
  withLock(file, () => fs.appendFileSync(file, `${JSON.stringify(entry)}\n`));
  return true;
}

/** Validate against fresh state while locked, then atomically replace it and log any effective change. */
function change(dir, { base, name, story = null, clear = false, token, agent, ci, now = Date.now, warn = console.error }) {
  if (agent && (clear || name !== "strict")) throw new Error("only the owner chooses a profile; an agent may only print or choose strict");
  if (!clear) rank(name);
  const file = path.join(dir, "profile.json");
  return withLock(file, () => {
    const at = typeof now === "function" ? now() : now;
    const state = readState(dir), from = current(base, state, story, warn);
    if (story != null && !clear && mergedStories(dir).has(Number(story))) throw new Error(`story ${story} has merged; its profile override has ended`);
    const next = structuredClone(state), by = agent || "owner";
    if (story != null) {
      if (clear) delete next.stories[story];
      else next.stories[story] = { profile: name, at: new Date(at).toISOString(), by };
    } else if (clear) delete next.clone;
    else next.clone = name;
    const to = current(base, next, story, warn);
    if (to.name === "quick" && ci === "local") throw new Error('profile quick is refused with prGate.ci: "local": choose standard or strict for a real local test run');
    if (rank(to.name) < rank(base) && !hasProof(dir, to.name, story, token, at)) {
      throw new Error(`profile ${to.name} is looser than default ${base}: use the dashboard start token (--token <t>), or name the profile in owner chat within 10 minutes`);
    }
    writeJson(file, next);
    if (from.name !== to.name) require("../story/facts").appendFact(path.join(dir, "facts.jsonl"), {
      kind: "profile-set", story, by, data: { by, from: from.name, to: to.name },
    }, at);
    return { from, to };
  });
}

module.exports = { effective, stricter, readState, storyOf, current, hasProof, recordDecision, change };
