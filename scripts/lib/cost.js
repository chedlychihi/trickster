// Measured costs stay separate by kind: agent, main and check clocks can overlap.
const path = require("node:path");
const { retainRuns } = require("./retention");
const { time } = require("./runs");
const recordMain = (...args) => require("./cost-main").recordMain(...args);
const rowsOf = (file) => require("./cost-main").rowsOf(file);
const FIELDS = ["input", "output", "cacheRead", "cacheWrite"];
const number = (value) => Number.isFinite(value) && value >= 0;
const tokensOk = (tokens) => tokens && FIELDS.every((key) => Number.isSafeInteger(tokens[key]) && tokens[key] >= 0);
const storyOf = (row) => row.kind === "check" ? row.for ?? row.story : row.story;
const idOf = (story) => Number(String(story || "").replace(/^[a-z]-/, "")) || null;

/** Subtract before date/story filters; a missing stop's tokens cannot be recovered from a cumulative record. */
function measured(rows, facts = []) {
  const previous = new Map(), checks = new Map(), out = [];
  for (const row of rows) {
    if (!["agent", "main", "codex", "check"].includes(row.kind)) continue;
    if (row.kind === "agent" && row.role === "unknown" && !row.tokens && row.seconds == null) continue;
    let tokens = tokensOk(row.tokens) ? { ...row.tokens } : null;
    if (row.kind === "agent" && tokens) {
      const old = row.agentId && previous.get(row.agentId);
      if (old) tokens = FIELDS.every((key) => tokens[key] >= old[key]) ? Object.fromEntries(FIELDS.map((key) => [key, tokens[key] - old[key]])) : null;
      else if (row.agentId && facts.some((fact) => fact.kind === "agent-stopped" && fact.data?.agentId === row.agentId
        && Date.parse(fact.ts) < Date.parse(row.at) - (number(row.seconds) ? row.seconds * 1000 : 0))) tokens = null;
      if (row.agentId) previous.set(row.agentId, row.tokens);
    }
    if (row.kind === "codex") tokens = Number.isSafeInteger(row.tokens?.total) && row.tokens.total >= 0 ? { total: row.tokens.total } : null;
    const one = { ...row, story: idOf(storyOf(row)), seconds: number(row.seconds) ? row.seconds : null, tokens };
    if (row.kind === "check" && row.on === "github" && row.sha) {
      const key = `${row.sha}:${row.answer || row.status}`;
      const old = checks.get(key);
      if (!old || (one.seconds ?? -1) > (old.seconds ?? -1)) checks.set(key, one);
    } else out.push(one);
  }
  return [...out, ...checks.values()];
}

function readCosts(ctx, now = Date.now()) {
  const rows = retainRuns(rowsOf(path.join(ctx.state, "runs.jsonl")), { ...ctx.config.state, now });
  const facts = rowsOf(path.join(ctx.state, "facts.jsonl"));
  return measured(rows, facts);
}

const show = (value) => number(value) ? String(value) : "not measured";
const tokenColumns = (tokens) => [...FIELDS.map((key) => show(tokens?.[key])), show(tokens?.total)];
function table(rows) {
  const out = ["| Run | Time | New | Written | Re-read | Cache write | Total used |", "|---|---|---|---|---|---|---|"];
  for (const row of rows) {
    const name = row.kind === "agent" ? `agent ${row.role || "unknown"} ${row.agentId || ""}` : row.kind === "check" ? `check ${row.on || "local"} ${(row.lanes || []).join(", ")}` : row.kind === "main" ? "main conversation" : "Codex";
    out.push(`| ${name.replace(/[|\r\n]/g, " ")} | ${time(row.seconds)} | ${tokenColumns(row.tokens).join(" | ")} |`);
  }
  for (const kind of ["agent", "main", "codex", "check"]) {
    const own = rows.filter((row) => row.kind === kind);
    if (!own.length) continue;
    const summed = { seconds: null, tokens: null };
    const seconds = own.filter((row) => row.seconds !== null);
    if (seconds.length) summed.seconds = seconds.reduce((sum, row) => sum + row.seconds, 0);
    for (const row of own.filter((one) => one.tokens)) for (const [key, value] of Object.entries(row.tokens)) {
      summed.tokens ||= {};
      summed.tokens[key] = (summed.tokens[key] || 0) + value;
    }
    out.push(`| ${kind} subtotal | ${time(summed.seconds)} | ${tokenColumns(summed.tokens).join(" | ")} |`);
    const missing = own.filter((row) => !row.tokens || row.seconds === null || row.missingTokens || row.missingSeconds).length;
    if (missing) out.push(`${kind} subtotal: without ${missing} run${missing === 1 ? "" : "s"} with unmeasured values.`);
  }
  return out;
}

function report(ctx, { stories = [], since = null } = {}) {
  const all = readCosts(ctx), rows = all.filter((row) => !since || Date.parse(row.at) >= since);
  const dates = all.map((row) => Date.parse(row.at)).filter(Number.isFinite);
  const out = [`Rows since ${dates.length ? new Date(Math.min(...dates)).toISOString() : "not measured"}; kept for ${ctx.config.state.retentionDays} days.`,
    "Times overlap; subtotals are separate for agents, main conversation, Codex and checks."];
  const ids = stories.length ? stories : [...new Set(rows.map((row) => row.story).filter(Boolean))].sort((a, b) => a - b);
  for (const id of ids) {
    const own = rows.filter((row) => row.story === id);
    out.push(`Story #${id}`, ...(own.length ? table(own) : ["not measured"]));
  }
  const main = rows.filter((row) => row.kind === "main"), shared = rows.filter((row) => row.story === null);
  const share = main.reduce((sum, row) => sum + (row.answers || 1), 0);
  const sharedCount = main.filter((row) => row.story === null).reduce((sum, row) => sum + (row.answers || 1), 0);
  out.push(`Shared: main conversation ${sharedCount} of ${share} measured answers${share ? ` (${Math.round(sharedCount / share * 100)}%)` : "; not measured"}.`, ...(shared.length ? table(shared) : []));
  if (!main.length) out.push("Main conversation: not measured.");
  return out.join("\n");
}

function tokensOn(ctx) {
  const values = [...new Set(Object.values(ctx.config.work.profiles).map((one) => one.runTokens))];
  // The usual shared answer needs no extra git process to choose a profile.
  return values.length === 1 ? values[0] === "on" : require("./workflow-mode").profileOf(ctx.root, ctx.config).runTokens === "on";
}
function tokenLine(ctx, rows) {
  if (!tokensOn(ctx)) return "";
  const sums = {};
  for (const row of rows) if (row.tokens) for (const [key, value] of Object.entries(row.tokens)) sums[key] = (sums[key] || 0) + value;
  const missing = rows.filter((row) => !row.tokens || row.missingTokens).length;
  if (!Object.keys(sums).length) return "; tokens not measured";
  return `; tokens ${Object.hasOwn(sums, "output") ? `${sums.input} new, ${sums.output} written, ${sums.cacheRead} re-read, ${sums.cacheWrite} cache write` : ""}${Object.hasOwn(sums, "total") ? `${Object.hasOwn(sums, "output") ? "; " : ""}${sums.total} Codex total` : ""}${missing ? ` (without ${missing} runs)` : ""}`;
}

function startOf(rows) {
  const starts = rows.map((row) => row.startedAt ? Date.parse(row.startedAt) : Date.parse(row.at) - (number(row.seconds) ? row.seconds * 1000 : 0)).filter(Number.isFinite);
  return starts.length ? Math.min(...starts) : null;
}

function built(store, fact) {
  const ctx = { root: store.root, state: store.dir, config: store.config }, story = idOf(fact.story), now = store.now();
  const rows = readCosts(ctx, now).filter((row) => row.story === story);
  const build = rows.filter((row) => row.kind === "codex" || (row.kind === "agent" && ["builder", "codex"].includes(row.role)));
  const start = startOf(rows), seconds = build.length ? build.every((row) => row.seconds !== null) ? build.reduce((sum, row) => sum + row.seconds, 0) : null : start === null ? null : Math.max(0, (now - start) / 1000);
  const facts = rowsOf(store.factsFile);
  const session = process.env.CLAUDE_CODE_SESSION_ID || facts.findLast((one) => idOf(one.story) === story && one.data?.session)?.data.session;
  require("../hooks/agents-status-lib").push(store.dir, session, `#${story}: built in ${time(seconds)}${tokenLine(ctx, build.length ? build : rows)}`);
}

function afterMerge(ctx, merges) {
  recordMain(ctx);
  const store = require("../story/store").openStore(ctx.root), list = store.read(), rows = readCosts(ctx);
  const oldest = Date.now() - ctx.config.state.retentionDays * 86400000;
  for (const merge of merges) {
    const linked = list.items.filter((one) => one.link?.pr === merge.number);
    // The watcher may not have attached the PR yet; an approval at its exact head is also evidence.
    const candidates = linked.length ? linked : list.items.filter((one) => list.facts.some((fact) => idOf(fact.story) === one.id
      && fact.kind === "approved" && fact.data?.sha && [merge.head, merge.from].includes(fact.data.sha)));
    const story = candidates.length === 1 ? candidates[0] : null;
    if (!story || !Number.isFinite(Date.parse(story.addedAt)) || Date.parse(story.addedAt) < oldest) continue;
    const own = rows.filter((row) => row.story === story.id), start = startOf(own);
    if (start === null) continue;
    const line = `#${story.id}: merged, ${time(Math.max(0, (Date.now() - start) / 1000))} after the start${tokenLine(ctx, own)}`;
    console.log(line);
    const session = list.facts.findLast((fact) => idOf(fact.story) === story.id && fact.data?.session)?.data.session;
    if (session && (require("./switches").nightOn(ctx.root) || require("./workflow-mode").currentMode(ctx.root, ctx.config) === "Away")) require("../hooks/agents-status-lib").push(ctx.state, session, line);
  }
}

module.exports = { recordMain, measured, readCosts, report, time, tokenLine, built, afterMerge };
