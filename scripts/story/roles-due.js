// #1190 (docs/specs/role-quality.md value 1): the view's one "Due:" line, the longest overdue of three roles that only
// this line starts. It reads files only (retros/, runs.jsonl, the facts, the running agents), never GitHub; git is asked
// once, for user.name, and only when the retro row is due. Tests: test/story/roles-due.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { readFacts } = require("./facts");
const { runningAgents } = require("./checkpoint");
const { readAgentRuns } = require("../lib/agent-runs");
const { isOwner } = require("../lib/workflow-mode");

const DAY = 86400000;
const two = (n) => String(n).padStart(2, "0");
const dayOf = (at) => { const d = new Date(at); return `${two(d.getDate())}-${two(d.getMonth() + 1)}`; };

/** The day of the newest report in retros/ (its local midnight), else null */
function lastReport(dir) {
  let names = [];
  try { names = fs.readdirSync(path.join(dir, "retros")); } catch { return null; } // no retro yet
  const newest = names.filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort().at(-1);
  return newest ? new Date(`${newest.slice(0, 10)}T00:00:00`).getTime() : null;
}

function ownerClone(store) {
  if (!String(store.config.project?.owner || "").trim()) return true;
  try {
    const user = execFileSync("git", ["config", "user.name"], { cwd: store.root, encoding: "utf8", windowsHide: true, timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).trim();
    return isOwner({ config: store.config, user });
  } catch { return false; } // no name set: not the owner
}

/** The line, or null */
function dueLine(store) {
  const now = store.now();
  const { facts } = readFacts(store.factsFile);
  const first = Date.parse(facts[0]?.ts);
  if (!Number.isFinite(first)) return null;
  const latest = (kind) => facts.reduce((at, fact) => (fact.kind === kind ? Math.max(at, Date.parse(fact.ts) || 0) : at), 0) || null;
  const runs = readAgentRuns(store.dir, now, Infinity);
  const ran = (role) => runs.reduce((at, row) => (row.role === role ? Math.max(at, Date.parse(row.at)) : at), 0) || null;
  const running = new Set(runningAgents(store.dir, now).map((one) => one.role));
  const lastRun = (at) => (at ? dayOf(at) : `none in ${store.config.state.retentionDays} days`);

  const rows = [];
  /** `since`: what the days past `period` count from (never happened: the first record); a run today or now silences the row */
  const row = (role, period, since, text, also = () => true) => {
    const overdue = now - (since ?? first) - period;
    const at = ran(role);
    if (overdue >= 0 && now - first >= period && !running.has(role) && !(at && now - at < DAY)) rows.push({ overdue, text, also });
  };
  const report = lastReport(store.dir);
  row("retro", 7 * DAY, report,
    `Due: retro (last report: ${report ? dayOf(report) : "never"}; last run: ${lastRun(ran("retro"))}): start trickster:retro, skill retro`, () => ownerClone(store));
  const docs = ran("docs-checker");
  if (facts.some((fact) => fact.kind === "merged" && Date.parse(fact.ts) > (docs ?? 0))) {
    row("docs-checker", 7 * DAY, docs, `Due: docs check (last run: ${lastRun(docs)}): start trickster:docs-checker, weekly pass`);
  }
  const learned = latest("learned");
  const attempt = latest("learn-tried");
  if (store.config.learn.enabled && !(attempt && now - attempt < DAY)) {
    row("prompt-reader", DAY, learned, `Due: learn (last: ${learned ? dayOf(learned) : "never"}): trickster story learn, then trickster:prompt-reader`);
  }
  return rows.sort((a, b) => b.overdue - a.overdue).find((one) => one.also())?.text ?? null;
}

module.exports = { dueLine, ownerClone };
