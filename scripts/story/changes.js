// What changed (#293 "What changed"): the merged work since a point, grouped by main
// story; a feature (or anything with a picture) is its own line with its story title, PRs and story; fixes, chores and
// docs with nothing on screen fold into one line per main story. Read by `trickster changes [--since <date>]`, session
// start (orchestrate), the session hand-off and the dashboard's /changes. Tests: test/dashboard/what-changed.test.js.

// A fact's story id when it is this clone's ("a-7", "7"); a clone without a letter yet takes any prefix
function localIdOf(fact, clone) {
  const found = /^(?:([^-]+)-)?(\d+)$/.exec(String(fact?.story ?? ""));
  return found && !(found[1] && clone && found[1] !== clone) ? Number(found[2]) : null;
}

const FOLDED = ["fix", "chore", "docs"];
const HOUR = 3600000;

/** The merged facts since a point (iso; none: all), by this clone's story id */
function mergedSince(facts, since, clone) {
  const from = Date.parse(since) || 0;
  const found = new Map();
  for (const fact of facts) {
    if (!require("./facts").isWork(fact) || !(Date.parse(fact.ts) >= from)) continue;
    const id = localIdOf(fact, clone);
    if (id !== null) found.set(id, [...(found.get(id) || []), fact]);
  }
  return found;
}

/** { items, facts, since (iso), clone } → [{ main: null, lines: [{ text, prs, stories, folded }] }], [] when nothing merged */
function whatChanged({ items = [], facts = [], since, clone }) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const prsOf = [...mergedSince(facts, since, clone)].filter(([id]) => byId.has(id))
    .map(([id, merges]) => [id, merges.map((fact) => Number(fact.data?.pr)).filter((pr) => pr > 0)]);
  const lines = [], fold = { text: "", prs: [], stories: [], titles: [], folded: true };
  for (const [id, prs] of prsOf) {
    const item = byId.get(id), sorted = [...prs].sort((a, b) => a - b);
    if (FOLDED.includes(item.kind) && !item.pictures?.some((one) => !require("./pictures").working(one))) {
      fold.prs.push(...sorted); fold.stories.push(id); fold.titles.push(item.title);
    } else lines.push({ text: item.title, prs: sorted, stories: [id], folded: false });
  }
  if (fold.stories.length) lines.push({ text: `Fixes and chores: ${fold.titles.join("; ")}`, prs: fold.prs, stories: fold.stories, folded: true });
  return lines.length ? [{ main: null, lines }] : [];
}

/** The digest as text lines (CLI, session start, hand-off); [] when nothing merged */
function changeLines(groups) {
  return groups.flatMap((group) => [
    ...group.lines.map((line) => `  - ${line.text} (${line.prs.map((pr) => `PR #${pr}`).join(", ")}; ${line.stories.map((id) => `#${id}`).join(", ")})`)]);
}

/** The point a `--since` / `?since=` names: a date (YYYY-MM-DD…), 24h, 7d or handoff (the last session hand-off) → iso or null */
function sincePoint(value, { session = null, now = Date.now() } = {}) {
  if (value === "24h") return new Date(now - 24 * HOUR).toISOString();
  if (value === "7d") return new Date(now - 7 * 24 * HOUR).toISOString();
  if (value === "handoff" || value === undefined) return session?.at || new Date(now - 24 * HOUR).toISOString();
  return /^\d{4}-\d{2}-\d{2}([T ][\d:.]+Z?)?$/.test(String(value)) && !Number.isNaN(Date.parse(value)) ? new Date(Date.parse(value)).toISOString() : null;
}

/** The digest of a store since a point → text lines */
function storeLines(store, since) {
  const { facts } = require("./facts").readFacts(store.factsFile);
  return changeLines(whatChanged({ items: store.read().items, facts, since, clone: store.clone() }));
}

/** `trickster changes [--since <date|24h|7d|handoff>]` → exit code */
function main(args, { cwd = process.cwd(), out = console.log, err = console.error } = {}) {
  const at = args.indexOf("--since");
  const store = require("./store").openStore(cwd);
  const since = sincePoint(at < 0 ? undefined : args[at + 1], { session: require("./handoffs").readSession(store.dir), now: store.now() });
  if (!since) { err(`trickster changes: --since takes a date (2026-11-10), 24h, 7d or handoff, not "${args[at + 1] ?? ""}"`); return 1; }
  const lines = storeLines(store, since);
  out(lines.length ? [`What changed since ${since.slice(0, 16).replace("T", " ")}:`, ...lines].join("\n") : `Nothing merged since ${since.slice(0, 16).replace("T", " ")}`);
  return 0;
}

module.exports = { mergedSince, whatChanged, changeLines, sincePoint, storeLines, main };
