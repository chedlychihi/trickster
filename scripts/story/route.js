// The work router's route rule (story #300, docs/specs/work-router.md "Spec values"): a card's ## Files and ## Build
// give its story one route, first match wins: risky (LIGHT_EXCLUDED, runtime.protected, prGate.router.riskyPaths and
// the core risky paths), tiny (every Files path in tinyPaths, or the Build at most tinyMaxLines changed lines; never a
// CLAUDE.md or AGENTS.md), else normal. The owner's pick (triage, card save --route) is kept; below a computed risky it
// needs the owner's decision entry. Tests: test/work-router.test.js, test/journeys/work-router.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { sectionsOf, pathsIn, LIGHT_EXCLUDED } = require("./cards");
const { DEFAULTS } = require("../lib/config-router");

const ROUTES = ["tiny", "normal", "risky"];
const RISKY_REFUSAL = "A risky card needs ## First real run: a dry run, a stale-branch test or a fresh temp project, before the first run on real state";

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

/** The route a card's text takes under a config (its defaults filled in or not) → { path, why } */
function routeOf(text, config = {}, root) {
  const router = config.prGate?.router;
  if (router === false) return { path: "normal", why: "normal" };
  const settings = { ...DEFAULTS, ...router };
  const sections = sectionsOf(text);
  const named = pathsIn(sections.Files);
  const files = named.map((file) => lightFile(root, file));
  const risky = [...LIGHT_EXCLUDED, ...(config.runtime?.protected || []), ...DEFAULTS.riskyPaths, ...settings.riskyPaths].map((one) => lightFile(root, one));
  // either way round: a Files folder or glob that contains a risky path is risky too (lightPathRefusal's covers(file, one))
  const hit = files.findIndex((file) => risky.some((one) => matches(one, file) || matches(file, one)));
  if (hit >= 0) return { path: "risky", why: `risky: ${named[hit]}` };
  if (!files.length || files.some((file) => /(^|\/)(claude|agents)\.md$/.test(file))) return { path: "normal", why: "normal" };
  if (files.every((file) => settings.tinyPaths.some((one) => matches(lightFile(root, one), file)))) return { path: "tiny", why: "tiny: docs only" };
  const lines = [...String(sections.Build || "").matchAll(/\b(\d+)\s+(?:changed\s+)?lines?\b/gi)].map((one) => Number(one[1]));
  const sum = lines.reduce((total, count) => total + count, 0);
  return settings.tinyMaxLines > 0 && lines.length && sum <= settings.tinyMaxLines ? { path: "tiny", why: `tiny: ${sum} lines` } : { path: "normal", why: "normal" };
}

/**
 * The route card save stores → { route } or { error }: the flag's (owner), else a kept owner pick, else the computed
 * one (auto). Below a computed risky needs a decision entry since the last card save; a risky card needs ## First real run.
 */
function chooseRoute(item, text, { config, root, flag, savedAt }) {
  const computed = routeOf(text, config, root);
  const route = flag ? { path: flag, by: "owner", why: "owner: card save --route" }
    : item.route?.by === "owner" ? item.route : { path: computed.path, by: "auto", why: computed.why.replace(`${computed.path}: `, "") };
  const decided = (item.log || []).some((entry) => entry.type === "decision" && (!savedAt || Date.parse(entry.at) >= Date.parse(savedAt)));
  if (computed.path === "risky" && route.path !== "risky" && !decided) {
    return { error: `#${item.id} is risky (${computed.why.slice("risky: ".length)}): record the owner's decision first (trickster story log ${item.id} --kind decision)` };
  }
  if (route.path === "risky" && !sectionsOf(text)["First real run"]) return { error: RISKY_REFUSAL };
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
  });
  return null;
}

module.exports = { ROUTES, RISKY_REFUSAL, lightFile, matches, routeOf, chooseRoute, migrateLightCards };
