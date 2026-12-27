// Run records of the checks under the state folder, with retention.
const fs = require("node:fs");
const path = require("node:path");
const { withLock, setAside, writeText } = require("./artifacts");
const { retainRuns } = require("./retention");
const time = (seconds) => Number.isFinite(seconds) && seconds >= 0 ? seconds < 60 ? `${Math.round(seconds)} s` : `${Math.round(seconds / 60)} min` : "not measured";

function read(file) {
  try { return fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse); } catch (error) {
    if (error.code === "ENOENT") return [];
    if (!(error instanceof SyntaxError)) throw error;
    console.error(`trickster: ${file} did not parse; moved aside as ${setAside(file)}`);
    return [];
  }
}
const kept = new Map(); // file -> { key, rows }
const stamp = (file) => { try { const one = fs.statSync(file); return `${one.size}:${one.mtimeMs}`; } catch { return "-"; } };
/** The log's rows for a display: parsed again only after the file's stamp changed; a half line is skipped, nothing moved aside */
function keptRows(file) {
  const key = stamp(file);
  let one = kept.get(file);
  if (one?.key !== key) kept.set(file, one = { key, rows: require("./cost-main").rowsOf(file) });
  return one.rows;
}
/** A red check or ship as retro entries (#395): one per red lane in one write; red: [{ lane, test | text }]; never throws */
function recordRed(ctx, kind, { red, reason, story }) {
  const log = path.join(ctx.state, "runs.jsonl");
  const rows = red?.length ? red : [{ lane: kind === "ship" ? "ship" : reason || "check", text: reason || "red" }];
  require("../story/retro-record").recordFor(ctx, rows.map((one) => ({ signal: `red-${kind}`, subject: one.lane, cause: `${kind} red: ${one.lane}`, evidence: `${one.test || one.text || "red"}; log ${log}`, by: kind })), { story });
}
function appendRun(ctx, kind, { sha, lanes = [], status = "red", reason, started, red, story, redOnBase, extra = {} }) {
  const file = path.join(ctx.state, "runs.jsonl");
  let written;
  withLock(file, () => {
    const rows = retainRuns(read(file), ctx.config.state);
    const row = { kind, branch: ctx.branch, sha, lanes, status, ...(reason ? { reason } : {}), seconds: (Date.now() - started) / 1000, at: new Date().toISOString(), ...extra };
    if (status === "red" && red?.length) row.red = red.slice(0, 10).map((one) => ({ lane: one.lane, test: String(one.test || one.tests?.[0] || one.text || "red").slice(0, 200), ...(one.file ? { file: String(one.file).slice(0, 200) } : {}), ...(one.tests?.length ? { tests: one.tests.slice(0, 10).map((line) => String(line).slice(0, 200)) } : {}) }));
    if (redOnBase?.length) row.redOnBase = redOnBase; // #837: lanes passed because the merge base was already red
    if (story && kind === "ship") row.story = String(story); // only a ship row (#1256): built-gate.js takes a check row's story as the end check
    if (story && kind === "check") row.for = String(story);
    // one atomic rewrite with the new row: a crash leaves the old log, never a half row
    writeText(file, [...rows, row].map((item) => `${JSON.stringify(item)}\n`).join(""));
    written = row;
  });
  if (kind === "check" && status === "green") {
    const tokens = Object.values(ctx.config.work.profiles).some((one) => one.runTokens === "on") ? require("./cost").tokenLine(ctx, [written]) : "";
    console.log(`green after ${time(written.seconds)}${tokens}`);
  }
  if (status === "red" && reason !== "unapproved" && ["check", "ship"].includes(kind)) recordRed(ctx, kind, { red, reason, story });
}
function main(args, cwd = process.cwd()) {
  let last = 20;
  const cost = require("./cost"), stories = [];
  let since = null;
  const summary = args.includes("--story") || args.includes("--since");
  if (summary) {
    for (let at = 0; at < args.length; at += 1) {
      if (args[at] === "--story") {
        const from = stories.length;
        while (/^[1-9]\d*$/.test(args[at + 1] || "")) stories.push(Number(args[++at]));
        if (stories.length === from || stories.some((id) => !Number.isSafeInteger(id))) throw new Error("runs --story: name one or more story ids");
      } else if (args[at] === "--since") {
        const match = /^(\d+)([dhm])$/.exec(args[++at] || "");
        if (!match || Number(match[1]) <= 0) throw new Error("runs --since: use a positive duration such as 7d");
        since = Date.now() - Number(match[1]) * { d: 86400000, h: 3600000, m: 60000 }[match[2]];
      } else throw new Error("runs [--story ID ...] [--since 7d] | runs [--last N]");
    }
  } else if (args.length) {
    if (args.length !== 2 || args[0] !== "--last" || !/^[1-9]\d*$/.test(args[1])) throw new Error("runs [--last N]: N must be a positive integer");
    last = Number(args[1]);
  }
  const ctx = require("../ship/context").context(cwd);
  cost.safely(() => cost.recordMain(ctx));
  if (summary) { console.log(cost.report(ctx, { stories, since })); return 0; }
  const file = path.join(ctx.state, "runs.jsonl");
  const rows = withLock(file, () => retainRuns(read(file), ctx.config.state));
  rows.slice(-last).forEach((row) => console.log(JSON.stringify(row)));
  return 0;
}

module.exports = { read, keptRows, appendRun, main, time };
