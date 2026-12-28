// `trickster audit --topics | --record <file>` (#1303, docs/specs/one-audit.md): what each topic of the audit costs, and
// the ledger of declined rows. The record file: { topic, items, minutes, declined: [keys], stories?: { key: id } }.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { rowFor, isTest } = require("../map/read");
const { trustDir } = require("../lib/main-checkout");

const LEDGER = ".trickster-baselines/audit.json"; // tracked, the dead weight rows only: tests and documentation keep their own
const KEPT_RUNS = 50;
const covered = (file) => ["JavaScript", "TypeScript", "Python"].includes(rowFor(file)?.name);
// the documentation audit's listing, skills/setup/audit.md step 2
const isDoc = (file) => /\.mdc?$/.test(file) && !/(^|\/)(specs|vendor|node_modules|third_party)\/|^(docs\/changes|test|\.trickster)|CHANGELOG|README/.test(file);

const TOPICS = [
  { name: "dead weight", reads: "code files the script searches; this chat reads the rows", minutes: 5, tokens: 50,
    count: (file) => covered(file) && !isTest(file), calls: () => 0 },
  { name: "tests", reads: "test files", minutes: 20, tokens: 300,
    count: (file) => covered(file) && isTest(file), calls: (n) => (n <= 30 ? 0 : Math.min(4, Math.ceil(n / 25))) },
  { name: "documentation", reads: "documents", minutes: 20, tokens: 300,
    count: isDoc, calls: (n) => Math.min(4, Math.ceil(n / 25)) },
];

const tracked = (root) => execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", timeout: 20000, maxBuffer: 256 * 1024 * 1024, windowsHide: true }).split("\0").filter(Boolean);

function hashOf(root, file) {
  try {
    if (!fs.lstatSync(path.join(root, file)).isFile()) return null;
    return crypto.createHash("sha1").update(fs.readFileSync(path.join(root, file), "latin1").replace(/\r\n/g, "\n"), "latin1").digest("hex");
  } catch { return null; }
}

function readLedger(root) {
  let text;
  try { text = fs.readFileSync(path.join(root, LEDGER), "utf8"); } catch (error) { if (error.code === "ENOENT") return { left: [], stories: {} }; throw error; }
  let data;
  try { data = JSON.parse(text); } catch { data = null; }
  if (!data || !Array.isArray(data.left ?? []) || typeof (data.stories ?? {}) !== "object") throw new Error(`${LEDGER} is not readable: fix or restore it`);
  return { ...data, left: data.left ?? [], stories: data.stories ?? {} };
}

// a key is "<topic>: <path>[: <name>]"
const pathOf = (key) => String(key).split(": ")[1] || "";
const nameOf = (key) => String(key).split(": ")[2];

function openStories(root, stories) {
  if (!Object.keys(stories).length) return () => false;
  const { isOpen } = require("../story/planner");
  const open = new Set(require("../story/store").openStore(root).read().items.filter(isOpen).map((item) => item.id));
  return (key) => open.has(Number(stories[key]));
}

/** The unused rows the ledger does not hold back: a declined file or part while the file is unchanged (or moved unchanged), a big row while its story is open */
function offered(root, rows) {
  const ledger = readLedger(root), held = openStories(root, ledger.stories);
  return rows.filter((row) => {
    const key = [`dead weight: ${row.file}`, row.name].filter(Boolean).join(": "), hash = hashOf(root, row.file);
    if (held(key)) return false;
    return !ledger.left.some((one) => one.hash === hash && (one.key === key || (one.key.startsWith("dead weight: ") && nameOf(one.key) === row.name && !fs.existsSync(path.join(root, pathOf(one.key))))));
  });
}

/** The ledger with this run's answers; an entry of a gone file follows its content to a new path, else goes */
function updated(root, ledger, declined, stories) {
  const left = new Map(ledger.left.map((one) => [one.key, one]));
  for (const key of declined) {
    const hash = hashOf(root, pathOf(key));
    if (!hash) throw new Error(`declined "${key}": no such file`);
    left.set(key, { key, hash });
  }
  let moved = null;
  for (const [key, one] of [...left]) {
    if (fs.existsSync(path.join(root, pathOf(key)))) continue;
    moved ||= new Map(tracked(root).map((file) => [hashOf(root, file), file]));
    left.delete(key);
    const to = moved.get(one.hash);
    if (to) { const next = key.replace(pathOf(key), () => to); left.set(next, { key: next, hash: one.hash }); }
  }
  return { ...ledger, left: [...left.values()], stories: { ...ledger.stories, ...stories } };
}

const runsFile = (root) => {
  const dir = trustDir(root);
  if (!dir) throw new Error("no trust folder: not in a git checkout");
  return path.join(dir, "audit-runs.json");
};
function readRuns(root) {
  try { const data = JSON.parse(fs.readFileSync(runsFile(root), "utf8")); return Array.isArray(data) ? data : []; } catch { return []; }
}

function record(root, file) {
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const { topic, items, minutes, declined = [], stories = {} } = data;
  if (!TOPICS.some((one) => one.name === topic) || !(items >= 0) || !(minutes >= 0) || !Array.isArray(declined)) throw new Error("the record needs topic, items, minutes and declined");
  const ledger = readLedger(root); // before any write: a broken ledger stores nothing
  const mine = declined.filter((key) => String(key).startsWith("dead weight: "));
  if (mine.length || Object.keys(stories).length) {
    const next = updated(root, ledger, mine, stories);
    fs.mkdirSync(path.dirname(path.join(root, LEDGER)), { recursive: true });
    fs.writeFileSync(path.join(root, LEDGER), `${JSON.stringify(next, null, 2)}\n`);
  }
  const to = runsFile(root);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, JSON.stringify([...readRuns(root), { topic, items, minutes, date: new Date().toISOString() }].slice(-KEPT_RUNS), null, 2));
}

/** One line a topic, cost first; no GitHub call and no slow count */
function sizes(root) {
  const files = tracked(root), runs = readRuns(root);
  return TOPICS.map((topic) => {
    const count = files.filter(topic.count).length;
    const last = runs.findLast((run) => run.topic === topic.name && run.items > 0 && run.minutes > 0);
    const time = last ? `${Math.max(1, Math.round((last.minutes * count) / last.items))} min` : `${topic.minutes} min (guess)`;
    return `${topic.name}: ${count} ${topic.reads}, ${topic.calls(count)} agent calls, about ${time}, about ${topic.tokens}k tokens (guess) plus this chat's reading`;
  });
}

module.exports = { LEDGER, offered, record, sizes };
