// #1270 (docs/specs/recap-in-chat.md, value 4): `story status --night`, the night run as one short Markdown table. Local
// data and one `gh pr list`; it writes nothing. Tests: test/story/night-status.test.js.
const path = require("node:path");
const { readJson } = require("../lib/artifacts");
const { get, nightOn } = require("../lib/switches");
const { oneLine } = require("./text");
const { mergedStories, cell, shortName, NAME } = require("./recap");

const GH_MS = 8000;
const WORDS = { "tests-written": "tests written", building: "being built", review: "in review", approved: "in review",
  shipped: "waits for the merge", "waiting-merge": "waits for the merge", "check-running": "checks running", "check-red": "check failed" };

// an agent's last report that left its work with nobody
const PROBLEMS = { BLOCKED: "blocked", NEEDS_CONTEXT: "needs an answer", RED: "check red" };

const clock = (at) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

// shortcut: nightOn's end rule again (switches.js is another story's file now); export it from there once that merged
function endOf(value, setAt) {
  const end = new Date(setAt);
  const [h, m] = value.split(":").map(Number);
  end.setHours(h, m, 0, 0);
  if (end.getTime() <= setAt) end.setDate(end.getDate() + 1);
  return end.getTime();
}

/** The first switch-on of the unbroken night: moving the end of a night that is on does not restart it */
function startOf(store, entry) {
  let run = null;
  for (const fact of require("./facts").readFacts(store.factsFile).facts) {
    if (fact.kind !== "switch-set" || fact.data?.name !== "nightRun") continue;
    const set = Date.parse(fact.ts);
    run = fact.data.to === "off" ? null : { at: run && set < endOf(run.value, run.set) ? run.at : set, value: fact.data.to, set };
  }
  const known = run?.value === entry.value && Math.abs(run.set - Date.parse(entry.at)) < 60000; // else the facts do not tell this night
  return known ? run.at : Date.parse(entry.at);
}

/** The recap name when it fits, else the title's short name */
function nameOf(item) {
  const written = item.recap?.what;
  return written && [...written].length <= NAME ? oneLine(written, NAME) : shortName(oneLine(item.title));
}

/** A section's rows: at most `most` entries, then `+n more`; none: "nothing" */
const some = (entries, most) => (entries.length ? [...entries.slice(0, most), ...(entries.length > most ? [`+${entries.length - most} more`] : [])] : ["nothing"]);

function agentStories(store) {
  const active = readJson(path.join(store.dir, "agents-active.json"), [], { warn: () => {} });
  // a job without a story number is null: it works on no story, and a pull request without one is nobody's
  return new Set(require("../dashboard/running").agentsOf(active, { now: store.now() }).map((agent) => agent.story).filter((story) => story !== null));
}

function inWork(store, list, agents, build) {
  const view = require("./view").readView(store.dir);
  const { states } = build(store, { modelOnly: true }).model;
  return list.items.filter((item) => item.stage !== "done" && states[item.id].id !== "merged" && (agents.has(item.id) || view.prs?.[item.link?.pr]?.state === "OPEN"))
    .map((item) => {
      const { id, text } = states[item.id];
      return `${nameOf(item)}: ${text.startsWith("fix round") ? "being fixed" : WORDS[id] || "in progress"}`;
    });
}

/** The red check of a pull request's newest head, or null: of each check only its newest run counts */
function redCheck(rollup, opts) {
  const { ciOf } = require("../dashboard/prs");
  const newest = new Map();
  const started = (check) => (Date.parse(check.startedAt) > 0 ? Date.parse(check.startedAt) : Infinity); // queued: no start yet
  for (const check of rollup || []) {
    const key = `${check.workflowName || ""} ${check.name || check.context}`;
    if (!newest.has(key) || started(check) >= started(newest.get(key))) newest.set(key, check);
  }
  const red = [...newest.values()].filter((check) => ciOf([check], opts) === "failure");
  // a required check is often only the verdict over the others, so another red one says more
  const found = red.find((check) => !opts.list?.includes(check.name)) || red[0];
  return found ? found.name || found.context || "check" : null;
}

/** [story id or null, line] for each open pull request with a red check, or null when GitHub does not answer; a project
 * whose checks don't run there, or without an origin repository, has none */
function redNow(store, list) {
  try {
    const repo = store.config.prGate?.ci === "github" && require("../ship/context").originRepo(store.root); // any host, as shipping
    if (!repo) return [];
    const prs = require("../lib/gh").ghJson(["pr", "list", "--repo", repo, "--state", "open", "--limit", "200", "--json", "number,headRefName,statusCheckRollup"], { cwd: store.root, timeout: GH_MS }) || [];
    return prs.flatMap((pr) => {
      const what = redCheck(pr.statusCheckRollup, { list: store.config.prGate?.requiredChecks, repo });
      if (!what) return [];
      const item = list.items.find((one) => one.link?.pr === pr.number || one.link?.branch === pr.headRefName);
      return [[item?.id ?? null, `${item ? nameOf(item) : oneLine(pr.headRefName, NAME)}: ${oneLine(what, NAME)} red`]];
    });
  } catch { return null; }
}

/** What nobody works on: a red check without an agent on its story, or a story whose last agent since `since` stopped with a problem */
function failed(store, list, agents, since) {
  const red = redNow(store, list);
  const found = (red || []).filter(([id]) => !agents.has(id));
  const seen = new Set(found.map(([id]) => id));
  for (const row of require("../lib/agent-runs").readAgentRuns(store.dir, store.now(), Infinity)) { // newest first
    if (seen.has(row.story)) continue;
    seen.add(row.story);
    const item = list.items.find((one) => one.id === row.story);
    if (!item || item.stage === "done" || agents.has(item.id) || !PROBLEMS[row.outcome] || Date.parse(row.at) < since) continue;
    found.push([item.id, `${nameOf(item)}: ${row.role} ${PROBLEMS[row.outcome]}`]);
  }
  const texts = [...(red ? [] : ["GitHub not readable"]), ...found.map(([, text]) => text)];
  return some(texts, 3);
}

/** The needs lines and the plan's open notes; only merges that wait for the owner */
function waiting(store, list) {
  const Tracks = require("./tracks");
  const { needsLines, mergeNeedsUser } = require("./needs-you");
  const facts = Tracks.localFacts(store);
  const needs = needsLines(list, facts, { title: nameOf, clean: (value) => oneLine(value, 60), mergeNeedsUser: (item) => mergeNeedsUser(store, item, facts) })
    .map((line) => (line.source === "merge" ? `${nameOf(list.items.find((item) => item.id === line.story))}: your merge` : line.text));
  return [...needs, ...(Tracks.readPlan(store.dir).needs || []).map((note) => oneLine(note.text, 60))];
}

/** #1328 value 9: what merged on the owner's standing yes since the night began, with its pictures */
function standingSince(store, list, since) {
  const { localIdOf } = require("./sync");
  return require("./facts").readFacts(store.factsFile).facts.filter((fact) => fact.kind === "look-standing" && Date.parse(fact.ts) >= since).flatMap((fact) => {
    const item = list.items.find((one) => one.id === localIdOf(fact, store.clone()));
    return item ? [`#${item.id} ${nameOf(item)}: ${(fact.data?.pictures || []).join(", ")}`] : [];
  });
}

function run({ store, out }, build) {
  if (!nightOn(store.root)) { out("No night run is on"); return 0; }
  const night = get(store.root, "nightRun").entry;
  const since = startOf(store, night);
  const list = store.read();
  const agents = agentStories(store);
  const merged = mergedStories(store, new Date(since).toISOString()).map(({ item }) => nameOf(item));
  const standing = standingSince(store, list, since);
  const rows = [
    ["Merged", [merged.length ? `${merged.length}: ${merged.slice(0, 3).join(", ")}${merged.length > 3 ? ` +${merged.length - 3}` : ""}` : "nothing"]],
    ...(standing.length ? [["Your standing yes", standing]] : []),
    ["In work", some(inWork(store, list, agents, build), 5)],
    ["Failed", failed(store, list, agents, since)],
    ["Waits for you", some(waiting(store, list), 3)],
  ];
  // several entries are several table rows, the name in the first only: a terminal shows `<br>` as text
  const table = rows.flatMap(([name, values]) => values.map((value, at) => `| ${at ? "" : `**${name}**`}${at ? "" : " "}| ${cell(value)} |`));
  out([`**Night run until ${night.value}** (since ${clock(since)})`, "", "| | |", "|---|---|", ...table].join("\n"));
  return 0;
}

module.exports = { run, endOf };
