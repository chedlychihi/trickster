// Measured costs stay separate by kind: agent, main and check clocks can overlap.
const path = require("node:path");
const fs = require("node:fs");
const { retainRuns } = require("./retention");
const { time } = require("./runs");
const { clockWords } = require("./story-clock");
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
  let stops;
  /** agent id → its earliest stop: one pass over the facts, at first need */
  const stoppedAt = (agentId) => {
    if (!stops) {
      stops = new Map();
      for (const fact of facts) {
        if (fact.kind !== "agent-stopped") continue;
        const at = Date.parse(fact.ts);
        if (at < (stops.get(fact.data?.agentId) ?? Infinity)) stops.set(fact.data?.agentId, at);
      }
    }
    return stops.get(agentId);
  };
  for (const row of rows) {
    if (!["agent", "main", "codex", "check"].includes(row.kind)) continue;
    if (row.kind === "agent" && row.role === "unknown" && !row.tokens && row.seconds == null) continue;
    let tokens = tokensOk(row.tokens) ? { ...row.tokens } : null;
    if (row.kind === "agent" && tokens) {
      const old = row.agentId && previous.get(row.agentId);
      if (old) tokens = FIELDS.every((key) => tokens[key] >= old[key]) ? Object.fromEntries(FIELDS.map((key) => [key, tokens[key] - old[key]])) : null;
      else if (row.agentId && stoppedAt(row.agentId) < Date.parse(row.at) - (number(row.seconds) ? row.seconds * 1000 : 0)) tokens = null;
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

/** Short from 10,000 up (114k, 3.3M); the run log keeps the exact numbers */
const short = (n) => n < 10000 ? String(n) : n < 999500 ? `${Math.round(n / 1000)}k` : `${(n / 1e6).toFixed(1)}M`;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** What a sum lacks: agent and Codex rows count as runs, a main row counts its answers */
function lacks(rows, lacking, partial = () => 0) {
  let runs = 0, answers = 0;
  for (const row of rows) {
    if (row.kind === "main") answers += lacking(row) ? row.answers || 1 : partial(row);
    else if (lacking(row) || partial(row)) runs += 1;
  }
  return [runs && plural(runs, "run"), answers && plural(answers, "answer")].filter(Boolean).join(" and ");
}
const show = (value) => number(value) ? short(value) : "not measured";
function table(rows) {
  const codex = rows.some((row) => row.kind === "codex"); // only a Codex job has one total
  // a check has no tokens by nature
  const tokenColumns = (kind, tokens) => [...FIELDS.map((key) => kind === "check" ? "-" : show(tokens?.[key])),
    ...(codex ? [kind === "codex" ? show(tokens?.total) : "-"] : [])];
  const head = ["Run", "Time", "New", "Written", "Re-read", "Cache write", ...(codex ? ["Total used"] : [])];
  const out = [`| ${head.join(" | ")} |`, `|${"---|".repeat(head.length)}`];
  for (const row of rows) {
    const name = row.kind === "agent" ? `agent ${row.role || "unknown"} ${row.agentId || ""}` : row.kind === "check" ? `check ${row.on || "local"} ${(row.lanes || []).join(", ")}` : row.kind === "main" ? "main conversation" : "Codex";
    out.push(`| ${name.replace(/[|\r\n]/g, " ")} | ${time(row.seconds)} | ${tokenColumns(row.kind, row.tokens).join(" | ")} |`);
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
    out.push(`| ${kind} subtotal | ${time(summed.seconds)} | ${tokenColumns(kind, summed.tokens).join(" | ")} |`);
    const missing = lacks(own, (row) => row.seconds === null || (kind !== "check" && !row.tokens),
      (row) => Math.max(row.missingSeconds || 0, (kind !== "check" && row.missingTokens) || 0));
    if (missing) out.push(`${kind} subtotal: without ${missing} with unmeasured values.`);
  }
  return out;
}

/** A sum over some rows; it says how many of them it lacks */
function cell(rows, value, format, partial) {
  if (!rows.length) return "-";
  const got = rows.map(value).filter(number);
  if (!got.length) return "not measured";
  const without = lacks(rows, (row) => !number(value(row)), (row) => row[partial] || 0);
  return `${format(got.reduce((sum, one) => sum + one, 0))}${without ? ` (without ${without})` : ""}`;
}
/** `--since` without `--story`: one line per story and one shared; the single runs are for `--story` */
function overview(groups) {
  const out = ["Written and re-read: agents and main conversation; Codex and checks have no such numbers.",
    "| Story | Agents | Main conversation | Codex | Checks | Written | Re-read |", "|---|---|---|---|---|---|---|"];
  for (const [name, rows] of groups) {
    const times = ["agent", "main", "codex", "check"].map((kind) => cell(rows.filter((row) => row.kind === kind), (row) => row.seconds, time, "missingSeconds"));
    const used = rows.filter((row) => row.kind === "agent" || row.kind === "main");
    const tokens = ["output", "cacheRead"].map((key) => cell(used, (row) => row.tokens?.[key], short, "missingTokens"));
    out.push(`| ${[name, ...times, ...tokens].join(" | ")} |`);
  }
  return out;
}

function report(ctx, { stories = [], since = null } = {}) {
  const all = readCosts(ctx), rows = all.filter((row) => !since || Date.parse(row.at) >= since);
  const dates = all.map((row) => Date.parse(row.at)).filter(Number.isFinite);
  const out = [`Rows since ${dates.length ? new Date(Math.min(...dates)).toISOString() : "not measured"}; kept for ${ctx.config.state.retentionDays} days.`,
    "Times overlap; subtotals are separate for agents, main conversation, Codex and checks.",
    ...(since ? ["The main conversation is counted by whole UTC days."] : [])];
  const ids = stories.length ? stories : [...new Set(rows.map((row) => row.story).filter(Boolean))].sort((a, b) => a - b);
  for (const id of stories) {
    const own = rows.filter((row) => row.story === id);
    out.push(`Story #${id}`, ...(own.length ? table(own) : ["not measured"]));
  }
  const main = rows.filter((row) => row.kind === "main"), shared = rows.filter((row) => row.story === null);
  const share = main.reduce((sum, row) => sum + (row.answers || 1), 0);
  const sharedCount = main.filter((row) => row.story === null).reduce((sum, row) => sum + (row.answers || 1), 0);
  const others = ["agent", "codex", "check"].flatMap((kind) => { const n = shared.filter((row) => row.kind === kind).length; return n ? [`${n} ${kind} run${n === 1 ? "" : "s"}`] : []; });
  out.push(`Shared (not tied to one story): main conversation ${sharedCount} of ${share} measured answers${share ? ` (${Math.round(sharedCount / share * 100)}%)` : "; not measured"}${others.length ? `; also ${others.join(", ")}` : ""}.`);
  if (!stories.length) out.push(...overview([...ids.map((id) => [`#${id}`, rows.filter((row) => row.story === id)]), ...(shared.length ? [["shared", shared]] : [])]));
  if (!main.length) out.push("Main conversation: not measured.");
  return out.join("\n");
}

function tokensOn(ctx) {
  const values = [...new Set(Object.values(ctx.config.work.profiles).map((one) => one.runTokens))];
  // The usual shared answer needs no extra git process to choose a profile.
  return values.length === 1 ? values[0] === "on" : require("./workflow-mode").profileOf(ctx.root, ctx.config).runTokens === "on";
}
function tokensText(ctx, rows) {
  if (!tokensOn(ctx)) return "";
  const used = rows.filter((row) => row.kind !== "check"), sums = {};
  if (!used.length) return ""; // a check has no tokens by nature
  for (const row of used) if (row.tokens) for (const [key, value] of Object.entries(row.tokens)) sums[key] = (sums[key] || 0) + value;
  const missing = lacks(used, (row) => !row.tokens, (row) => row.missingTokens || 0);
  if (!Object.keys(sums).length) return "; tokens not measured";
  return `; tokens ${Object.hasOwn(sums, "output") ? `${short(sums.input)} new, ${short(sums.output)} written, ${short(sums.cacheRead)} re-read, ${short(sums.cacheWrite)} cache write` : ""}${Object.hasOwn(sums, "total") ? `${Object.hasOwn(sums, "output") ? "; " : ""}${short(sums.total)} Codex total` : ""}${missing ? ` (without ${missing})` : ""}`;
}

/** A count that fails never stops a fact, a check, a merge or a Codex job: it says "not measured" at most */
function safely(count, fallback) {
  try { return count(); } catch (error) {
    console.error(`trickster: cost not measured: ${String(error.message).split("\n")[0]}`);
    return fallback;
  }
}
const tokenLine = (ctx, rows) => safely(() => tokensText(ctx, rows), "; tokens not measured");

function startOf(rows) {
  const starts = rows.map((row) => row.startedAt ? Date.parse(row.startedAt) : Date.parse(row.at) - (number(row.seconds) ? row.seconds * 1000 : 0)).filter(Number.isFinite);
  return starts.length ? Math.min(...starts) : null;
}

const built = (store, fact) => safely(() => builtLine(store, fact));
function builtLine(store, fact) {
  const ctx = { root: store.root, state: store.dir, config: store.config }, story = idOf(fact.story), now = store.now();
  const own = () => readCosts(ctx, now).filter((row) => row.story === story);
  const builds = (row) => row.kind === "codex" || (row.kind === "agent" && ["builder", "codex"].includes(row.role));
  let rows = own();
  const build = rows.filter(builds);
  let counted = true;
  if (!build.length) { // built in the main conversation: its rows exist only once counted
    counted = safely(() => { recordMain(ctx, { now }); return true; }, false);
    rows = own();
  }
  const start = counted ? startOf(rows) : null, seconds = build.length ? build.every((row) => row.seconds !== null) ? build.reduce((sum, row) => sum + row.seconds, 0) : null : start === null ? null : Math.max(0, (now - start) / 1000);
  const facts = rowsOf(store.factsFile);
  const session = process.env.CLAUDE_CODE_SESSION_ID || facts.findLast((one) => idOf(one.story) === story && one.data?.session)?.data.session;
  require("../hooks/agents-status-lib").push(store.dir, session, `#${story}: built in ${time(seconds)}${tokenLine(ctx, build.length ? build : rows)}`, true);
}

function mergeEnd(facts, number, linked, now) {
  let pr = linked, ended = null;
  for (const fact of facts) {
    if (["pr", "shipped"].includes(fact.kind)) {
      pr = fact.data?.pr ?? pr;
      if (pr === number) ended = null;
    }
    if (fact.kind !== "merged") continue;
    pr = fact.data?.pr ?? pr;
    if (pr === number) ended = Date.parse(fact.ts);
  }
  return ended ?? now;
}

function runningFor(ctx, story, now) {
  const read = (file, fallback) => { try { return JSON.parse(fs.readFileSync(path.join(ctx.state, file), "utf8")); } catch { return fallback; } };
  const entries = read("agents-active.json", []), background = read("background.json", []);
  const running = (Array.isArray(entries) ? entries : []).filter((entry) => entry
    && idOf(entry.story ?? /^#(\d+)(?!\d)/.exec(String(entry.job ?? ""))?.[1]) === story
    && require("../story/agent-pulse").listed(entry, Array.isArray(background) ? background : [], now))
    .map((entry) => ({ kind: "agent", startedAt: entry.since }));
  const job = read(path.join("codex", `${story}.json`), null);
  if (job?.state === "running") running.push({ kind: "codex", startedAt: job.startedAt });
  return running;
}

function afterMerge(ctx, merges) {
  recordMain(ctx);
  // Read the facts before costs: a damaged log must not hide the facts already available to the clock.
  const store = require("../story/store").openStore(ctx.root), list = store.read(), rows = readCosts(ctx);
  const now = Date.now(), oldest = now - ctx.config.state.retentionDays * 86400000;
  for (const merge of merges) {
    const linked = list.items.filter((one) => one.link?.pr === merge.number);
    // The watcher may not have attached the PR yet; an approval at its exact head is also evidence.
    const candidates = linked.length ? linked : list.items.filter((one) => list.facts.some((fact) => idOf(fact.story) === one.id
      && fact.kind === "approved" && fact.data?.sha && [merge.head, merge.from].includes(fact.data.sha)));
    const story = candidates.length === 1 ? candidates[0] : null;
    if (!story || !Number.isFinite(Date.parse(story.addedAt)) || Date.parse(story.addedAt) < oldest) continue;
    const own = rows.filter((row) => row.story === story.id);
    const facts = list.facts.filter((fact) => idOf(fact.story) === story.id && Number.isFinite(Date.parse(fact.ts)) && Date.parse(fact.ts) <= now)
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    const end = mergeEnd(facts, merge.number, story.link?.pr, now);
    const clock = clockWords({ kind: "merged", done: own, running: runningFor(ctx, story.id, now), facts, end });
    if (clock.seconds === null) continue;
    const line = `#${story.id}: merged, ${clock.total} after the start${clock.parts ? `: ${clock.parts}` : ""}${tokenLine(ctx, own)}`;
    console.log(line);
    const session = list.facts.findLast((fact) => idOf(fact.story) === story.id && fact.data?.session)?.data.session;
    if (session && (require("./switches").nightOn(ctx.root) || require("./workflow-mode").currentMode(ctx.root, ctx.config) === "Away")) require("../hooks/agents-status-lib").push(ctx.state, session, line, true);
  }
}

module.exports = { safely, recordMain, measured, readCosts, report, time, tokenLine, tokensOn, short, startOf, built, afterMerge };
