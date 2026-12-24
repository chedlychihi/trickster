// #1270 (docs/specs/recap-in-chat.md, value 4): `story status --night`, the night run as one short Markdown table. Local
// data and one `gh pr list`; it writes nothing. Tests: test/story/night-status.test.js.
const path = require("node:path");
const { readJson } = require("../lib/artifacts");
const { get, nightOn } = require("../lib/switches");
const { oneLine } = require("./text");
const { mergedStories, cell, NAME } = require("./recap");

const GH_MS = 8000;
const WORDS = { "tests-written": "tests written", building: "being built", review: "in review", approved: "in review",
  shipped: "waits for the merge", "waiting-merge": "waits for the merge", "check-running": "checks running", "check-red": "check failed" };

const clock = (at) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** The recap name when it fits, else the title cut at a word */
function nameOf(item) {
  const short = item.recap?.what;
  if (short && [...short].length <= NAME) return oneLine(short, NAME);
  const chars = [...oneLine(item.title)];
  if (chars.length <= NAME) return chars.join("");
  const head = chars.slice(0, NAME + 1).join("");
  const space = head.lastIndexOf(" ");
  return `${(space > 0 ? head.slice(0, space) : chars.slice(0, NAME).join("")).trimEnd()}…`;
}

/** At most `most` entries then `+n`, or "nothing" */
const some = (entries, most, join) => (entries.length ? `${entries.slice(0, most).join(join)}${entries.length > most ? ` +${entries.length - most}` : ""}` : "nothing");

function inWork(store, list, view) {
  const { states } = require("./cli-status").build(store, { modelOnly: true }).model;
  const active = readJson(path.join(store.dir, "agents-active.json"), [], { warn: () => {} });
  const agents = new Set(require("../dashboard/running").agentsOf(active, { now: store.now() }).map((agent) => agent.story));
  return list.items.filter((item) => item.stage !== "done" && states[item.id].id !== "merged" && (agents.has(item.id) || view.prs?.[item.link?.pr]?.state === "OPEN"))
    .map((item) => {
      const { id, text } = states[item.id];
      return `${nameOf(item)}: ${text.startsWith("fix round") ? "being fixed" : WORDS[id] || "in progress"}`;
    });
}

/** The open pull requests whose checks are red now, or null when GitHub does not answer */
function redNow(store, list) {
  const { ciOf, githubRepo } = require("../dashboard/prs");
  try {
    const repo = githubRepo(store.root);
    const prs = require("../lib/gh").ghJson(["pr", "list", ...(repo ? ["--repo", repo] : []), "--state", "open", "--limit", "200", "--json", "number,headRefName,statusCheckRollup"], { cwd: store.root, timeout: GH_MS }) || [];
    return prs.filter((pr) => ciOf(pr.statusCheckRollup, { list: store.config.prGate?.requiredChecks, repo }) === "failure").map((pr) => {
      const item = list.items.find((one) => one.link?.pr === pr.number || one.link?.branch === pr.headRefName);
      return item ? nameOf(item) : oneLine(pr.headRefName, NAME);
    });
  } catch { return null; }
}

/** The needs lines and the plan's open notes; no merge while auto merge is on */
function waiting(store, list) {
  const autoMerge = get(store.root, "autoMerge").value === "on";
  const Tracks = require("./tracks");
  const lines = require("./needs-you").needsLines(list, Tracks.localFacts(store), { title: nameOf, clean: (value) => oneLine(value, 60) })
    .filter((line) => !(autoMerge && line.source === "merge"))
    .map((line) => (line.source === "merge" ? `${nameOf(list.items.find((item) => item.id === line.story))}: your merge` : line.text));
  return [...lines, ...(Tracks.readPlan(store.dir).needs || []).map((note) => oneLine(note.text, 60))];
}

function run({ store, out }) {
  if (!nightOn(store.root)) { out("No night run is on"); return 0; }
  const night = get(store.root, "nightRun").entry;
  const list = store.read();
  const merged = mergedStories(store, night.at).map(({ item }) => nameOf(item));
  const red = redNow(store, list);
  const rows = [
    ["Merged", merged.length ? `${merged.length}: ${some(merged, 3, ", ")}` : "nothing"],
    ["In work", some(inWork(store, list, require("./view").readView(store.dir)), 5, " · ")],
    ["Failed", red ? some(red, 3, ", ") : "GitHub not readable"],
    ["Waits for you", some(waiting(store, list), 3, " · ")],
  ];
  out([`**Night run until ${night.value}** (since ${clock(night.at)})`, "", "| | |", "|---|---|", ...rows.map(([name, value]) => `| **${name}** | ${cell(value)} |`)].join("\n"));
  return 0;
}

module.exports = { run };
