// The work router's route rule (story #300 "Spec values"): a card's File column and Change cells
// give its story one route, first match wins: risky (LIGHT_EXCLUDED, runtime.protected, prGate.router.riskyPaths and
// the core risky paths), tiny (every File path in tinyPaths, or the Change cells at most tinyMaxLines changed lines; never a
// CLAUDE.md or AGENTS.md), else normal. The owner's pick (triage, card save --route) is kept; below a computed risky it
// needs the owner's decision entry. Tests: test/story/work-router.test.js, test/story/work-router-journey.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { filesOf, parseCard, isCode } = require("./cards");
const { LIGHT_EXCLUDED } = require("../lib/risky-list");
const { DEFAULTS, HARMLESS } = require("../lib/config-router");
const { callOnly } = require("../ship/accept"); // #1265 value 6: the call is no fix round
const Own = require("../lib/own-agents"); // #1198: the file of every placed agent is risky

const ROUTES = ["tiny", "normal", "risky"];
const RISKY_REFUSAL = 'A risky card needs a First real run row in its "| Can fail | Test |" table: a dry run, a stale-branch test or a fresh temp project, before the first run on real state';

// Resolve existing ancestors too: new files and Windows short names/junctions use the same canonical root.
function lightFile(root, file) {
  if (!root) return path.posix.normalize(file.replace(/\\/g, "/")).toLowerCase();
  let ancestor = path.resolve(root, file);
  const tail = [];
  while (!fs.existsSync(ancestor)) { tail.unshift(path.basename(ancestor)); ancestor = path.dirname(ancestor); }
  const directory = /[\\/]$/.test(file) || (!tail.length && fs.statSync(ancestor).isDirectory());
  const relative = path.relative(fs.realpathSync.native(root), path.join(fs.realpathSync.native(ancestor), ...tail)).replace(/\\/g, "/").toLowerCase();
  return relative + (directory ? "/" : "");
}

/** A glob (`**` any folders, `*` within a name) or a plain path (the file, or a folder and all below it) */
function matches(pattern, file) {
  if (!pattern.includes("*")) { const dir = pattern.replace(/\/$/, ""); return file === dir || file.startsWith(`${dir}/`); }
  const parts = pattern.split(/(\*\*\/|\*\*|\*)/).map((part) => ({ "**/": "(?:.*/)?", "**": ".*", "*": "[^/]*" })[part] ?? part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${parts.join("")}$`).test(file);
}

/** The one risky list (#677 P3): the core (LIGHT_EXCLUDED, the core paths) and what a project wrote itself (runtime.protected, its
 * riskyPaths unless the router is off or the list is the core's own filled in, its own agents) */
function riskyList(config) {
  const router = config.prGate?.router;
  const written = router === false ? undefined : router?.riskyPaths;
  const project = !written || JSON.stringify(written) === JSON.stringify(DEFAULTS.riskyPaths) ? [] : written;
  return { core: [...LIGHT_EXCLUDED, ...DEFAULTS.riskyPaths], own: [...(config.runtime?.protected || []), ...project, ...Own.entriesOf(config).map((one) => one.file)] };
}

/** #1265 value 5: the core entries a file's name lifts it from; a folder, a glob or a path that resolves elsewhere (a link) lifts none */
function lifted(name, file) {
  const typed = path.posix.normalize(String(name).replace(/\\/g, "/"));
  if (/[*]|\/$/.test(typed) || typed.toLowerCase() !== file) return [];
  return HARMLESS.lifts.filter((one) => one.is(typed)).flatMap((one) => one.from);
}

/** The first changed file (a rename's both names are in the list) that the risky list matches, else null; the router's switch does not
 * turn it off. `settings`: the settings file's core entry is lifted: its change is ordinary (ship/settings-diff.js), or a card only
 * names it and the merge judges the real change */
function riskyHit(files, config = {}, root, { settings = false } = {}) {
  const { core, own } = riskyList(config);
  return files.find((name) => {
    const file = lightFile(root, name), off = [...lifted(name, file), ...(settings && name === "trickster.config.json" ? [name] : [])];
    return [...core.filter((one) => !off.includes(one)), ...own].map((one) => lightFile(root, one)).some((one) => matches(one, file) || matches(file, one));
  }) ?? null;
}

/** The route a card's text takes under a config (its defaults filled in or not) → { path, why } */
function routeOf(text, config = {}, root) {
  const router = config.prGate?.router;
  if (router === false) return { path: "normal", why: "normal" };
  const settings = { ...DEFAULTS, ...router };
  const named = filesOf(text);
  const files = named.map((file) => lightFile(root, file));
  // either way round: a File folder or glob that contains a risky path is risky too (lightPathRefusal's covers(file, one))
  const hit = riskyHit(named, config, root, { settings: true });
  if (hit !== null) return { path: "risky", why: `risky: ${hit}` };
  if (!files.length || files.some((file) => /(^|\/)(claude|agents)\.md$/.test(file))) return { path: "normal", why: "normal" };
  if (files.every((file) => settings.tinyPaths.some((one) => matches(lightFile(root, one), file)))) return { path: "tiny", why: "tiny: docs only" };
  const changes = (parseCard(text).steps || []).map((step) => step.change).join("\n");
  const lines = [...changes.matchAll(/\b(\d+)\s+(?:changed\s+)?lines?\b/gi)].map((one) => Number(one[1]));
  const sum = lines.reduce((total, count) => total + count, 0);
  return settings.tinyMaxLines > 0 && lines.length && sum <= settings.tinyMaxLines ? { path: "tiny", why: `tiny: ${sum} lines` } : { path: "normal", why: "normal" };
}

/** The line a tiny route's brief names its size with, from routeOf's own setting; none for a docs-only route or no line rule */
function tinyLimit(item, config = {}) {
  const max = { ...DEFAULTS, ...config.prGate?.router }.tinyMaxLines;
  if (item.route?.path !== "tiny" || item.route.why === "docs only" || config.prGate?.router === false || !(max > 0)) return "";
  return `Route: tiny (at most ${max} lines)`;
}

/**
 * The route card save stores → { route } or { error }: the flag's (owner), else a kept owner pick, else the computed
 * one (auto). Below a computed risky needs a decision entry since the last card save; a risky card needs a First real run row.
 */
function chooseRoute(item, text, { config, root, flag, savedAt }) {
  const computed = routeOf(text, config, root);
  const route = flag ? { path: flag, by: "owner", why: "owner: card save --route" }
    : item.route?.by === "owner" ? item.route : { path: computed.path, by: "auto", why: computed.why.replace(`${computed.path}: `, "") };
  const decided = (item.log || []).some((entry) => require("./log-types").ownersAnswer(entry) && (!savedAt || Date.parse(entry.at) >= Date.parse(savedAt)));
  if (computed.path === "risky" && route.path !== "risky" && !decided) {
    return { error: `#${item.id} is risky (${computed.why.slice("risky: ".length)}): record the owner's decision first (trickster story log ${item.id} --kind decision)` };
  }
  if (route.path === "risky" && !require("./card-shape").answered(parseCard(text).risk?.["First real run"])) return { error: RISKY_REFUSAL };
  return { route };
}

/** MIGRATIONS `to: 5`: each saved card with path "light" loses it; its story gets the tiny route unless it has one */
function migrateLightCards(dir) {
  const { readJson, writeJson, withLock } = require("../lib/artifacts");
  const folder = path.join(dir, "cards");
  const light = (fs.existsSync(folder) ? fs.readdirSync(folder) : []).filter((name) => name.endsWith(".json"))
    .map((name) => ({ file: path.join(folder, name), card: readJson(path.join(folder, name), null) })).filter((one) => one.card?.path === "light");
  if (!light.length) return null;
  const file = path.join(dir, "stories.json");
  withLock(file, () => {
    const list = readJson(file, null);
    const ids = new Set(light.map((one) => Number(one.card.id)));
    if (Array.isArray(list?.items)) writeJson(file, { ...list, items: list.items.map((item) => (ids.has(item.id) && !item.route ? { ...item, route: { path: "tiny", by: "auto", why: "light path" } } : item)) });
    for (const { file: cardFile, card: { path: _, ...card } } of light) writeJson(cardFile, card);
    require("./copies").baseline(dir);
  });
  return null;
}

const WORDS = /^(more|accept|split|drop)\b/i;
const at = (value) => Date.parse(value);

/**
 * The reset (#84 Part 0, work-router Part 3): the story's latest `merged` fact not forced (strictly after it), or its
 * latest round-cap question the hook wrote and the owner answered with one of the four words plus a `decision` entry of
 * source owner at the step's doneAt (from that instant on). Else none. → { from, strict, more } (from: ms)
 */
function resetOf(facts, steps = [], log = []) {
  const merged = Math.max(-1, ...facts.filter((one) => one.kind === "merged" && one.via !== "forced").map((one) => at(one.ts)).filter(Number.isFinite));
  const ruled = steps.filter((step) => step.by === "hook" && step.type === "question" && /^Round cap: #\d+/.test(step.text) && step.done && ["owner", "orchestrator"].includes(step.doneBy)
    && WORDS.test(String(step.answer ?? "").trim()) && (log || []).some((entry) => entry.type === "decision" && /^(owner|orchestrator)\b/.test(String(entry.source)) && entry.at === step.doneAt));
  const last = ruled.map((step) => ({ step, from: at(step.doneAt) })).filter((one) => Number.isFinite(one.from)).sort((a, b) => a.from - b.from).at(-1);
  if (last && last.from > merged) return { from: last.from, strict: false, more: /^more\b/i.test(String(last.step.answer).trim()) };
  return { from: merged, strict: true, more: false };
}

const effective = (fact) => (fact.data?.verdict === "BLOCKED" && Number(fact.data?.findings) > 0 ? "CHANGES" : fact.data?.verdict);

/**
 * The review rounds since the reset: the story's verdict facts (not forced) grouped by sha in order, a round CHANGES when
 * any verdict is (a BLOCKED one that lists findings counts as CHANGES), else APPROVED when any is, else BLOCKED; each
 * sha "unknown" is a round of its own. → { rounds: [{ sha, verdict }], changes, more? } (more: the reset was an answer "more")
 */
function rounds(facts = [], steps = [], log = []) {
  const reset = resetOf(facts, steps, log);
  const list = [];
  for (const fact of facts) {
    const when = at(fact.ts);
    if (fact.kind !== "verdict" || fact.via === "forced" || callOnly(fact) || !(reset.strict ? when > reset.from : when >= reset.from)) continue;
    const said = effective(fact);
    const round = fact.data.sha === "unknown" ? null : list.find((one) => one.sha === fact.data.sha);
    if (round) round.said.push(said); else list.push({ sha: fact.data.sha, said: [said] });
  }
  const all = list.map((one) => ({ sha: one.sha, verdict: one.said.includes("CHANGES") ? "CHANGES" : one.said.includes("APPROVED") ? "APPROVED" : "BLOCKED" }));
  const result = { rounds: all, changes: all.filter((one) => one.verdict === "CHANGES").length };
  return reset.more ? { ...result, more: true } : result;
}

/** Does the story owe the owner a round-cap question: the CHANGES rounds since the reset passed `fixRounds` (after a "more": the first one) */
const due = (counted, fixRounds = 2) => counted.changes >= (counted.more ? 1 : fixRounds + 1);

/** #438 Fix 9c: the distinct code files of a card's File column; a story is night-sized with at most NIGHT_ITEMS */
const NIGHT_ITEMS = 4;
const buildItems = (text) => filesOf(text).filter(isCode).length;

module.exports = { tinyLimit, buildItems, NIGHT_ITEMS, resetOf, rounds, due, ROUTES, RISKY_REFUSAL, lightFile, matches, riskyHit, routeOf, chooseRoute, migrateLightCards };
