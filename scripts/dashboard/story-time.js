// "Time it took" and the History run rows of the story window (docs/specs/cost-on-screen.md): both from the same cost rows,
// so one window shows one total. Numbers only; the words are TimeTook.jsx's.
const { keptCosts } = require("./numbers");
const { viewsOf } = require("./story-view");
const { short, startOf, tokensOn } = require("../lib/cost");

const ORDER = ["Spec", "Tests", "Building", "Review", "Checks", "Look", "Merge", "Other"];
const STEP = new Map([["spec-writer", "Spec"], ["spec-reviewer", "Spec"], ["test-writer", "Tests"], ["builder", "Building"], ["cavecrew-builder", "Building"],
  ["card-reviewer", "Review"], ["security-reviewer", "Review"], ["isolation-reviewer", "Review"], ["module-reviewer", "Review"], ["cavecrew-reviewer", "Review"],
  ["screens-checker", "Look"], ["pr-shipper", "Merge"], ["ci-fixer", "Merge"]]);
const outcome = (value) => ["CHANGES", "PARTIAL", "RED", "red"].includes(value) ? "changes" : ["BLOCKED", "NEEDS_CONTEXT"].includes(value) ? "blocked" : "done";
const elapsed = (from, to) => Number.isFinite(Date.parse(from)) ? Math.max(0, Math.round((to - Date.parse(from)) / 1000)) : null;
const sum = (rows, value) => rows.map(value).filter(Number.isFinite).reduce((all, one) => (all ?? 0) + one, null);

/** The story's finished stretches and what runs now; a Codex job file counts only while the run log has no row of it */
function stretches(state, item, job, rows) {
  const done = rows.filter((row) => (row.kind === "agent" || row.kind === "codex") && Number.isFinite(Date.parse(row.at)));
  const running = state.agents.filter((one) => one.story === item.id).map((one) => ({ kind: "agent", role: one.role, startedAt: one.since }));
  const kept = (at) => state.now - Date.parse(at) <= (state.config.state?.retentionDays ?? 30) * 86400000;
  if (job?.state === "running") running.push({ kind: "codex", role: "codex", startedAt: job.startedAt });
  else if (job && kept(job.finishedAt || job.startedAt) && !done.some((row) => row.job === job.startedAt)) {
    done.push({ kind: "codex", at: job.finishedAt || job.startedAt, startedAt: job.startedAt, seconds: elapsed(job.startedAt, Date.parse(job.finishedAt) || state.now), status: job.state });
  }
  return { done, running };
}

/** One row an agent: time and written tokens summed; day, words and outcome of the newest stretch; what runs now is its own row */
function historyRuns(state, done, running, tokens) {
  const agents = new Map();
  for (const row of done) {
    const id = row.kind === "codex" ? `codex ${row.job ?? row.at}` : row.agentId || `${row.at}|${row.role}`;
    agents.set(id, [...(agents.get(id) || []), row]);
  }
  const rows = [...agents.values()].map((own) => {
    const last = own.reduce((a, b) => (Date.parse(b.at) >= Date.parse(a.at) ? b : a)), codex = last.kind === "codex";
    const written = sum(own, (row) => row.tokens?.output);
    return { role: codex ? "codex" : last.role, at: last.at, seconds: sum(own, (row) => row.seconds), outcome: outcome(codex ? last.status : last.outcome), written,
      ...(tokens && written !== null ? { wrote: short(written) } : {}), ...(last.plain ? { plain: String(last.plain) } : {}),
      ...(last.line ? { line: String(last.line).split(/\r?\n/)[0].slice(0, 200) } : {}) };
  });
  for (const one of running) rows.push({ role: one.role, at: one.startedAt, seconds: elapsed(one.startedAt, state.now), outcome: "running", written: null });
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** One line a step; a ux-reviewer stretch starting at `from` or later is Look, else Spec */
function stepsOf(done, checks, from, tokens) {
  const by = new Map();
  const add = (step, row) => by.set(step, [...(by.get(step) || []), row]);
  for (const row of done.filter((one) => one.seconds !== null)) {
    add(row.kind === "codex" ? "Building" : row.role === "ux-reviewer" ? (startOf([row]) >= from ? "Look" : "Spec") : STEP.get(row.role) || "Other", row);
  }
  for (const row of checks) add("Checks", row);
  return ORDER.filter((step) => by.has(step)).map((step) => {
    const own = by.get(step), written = tokens ? sum(own.filter((row) => row.kind === "agent"), (row) => row.tokens?.output) : null;
    return { step, seconds: sum(own, (row) => row.seconds), ...(written === null ? {} : { wrote: short(written) }) };
  });
}

/** Written tokens only; Codex has one total, so it is left out and said */
function tokensOf(done) {
  const agents = done.filter((row) => row.kind === "agent"), got = agents.filter((row) => row.tokens);
  if (!got.length) return { written: null };
  return { written: short(sum(got, (row) => row.tokens.output) ?? 0), codex: done.length > agents.length, runs: agents.length - got.length };
}

/** The line's numbers, or null for a story not started */
function timeOf(state, item, facts, { done, running }, rows, tokens) {
  const stage = viewsOf(state)[item.id]?.stage, finished = item.stage === "done" || !stage;
  const any = done.length || running.length;
  if (!any && !finished && ["inbox", "todo", "hold"].includes(stage)) return null;
  const days = state.config.state?.retentionDays ?? 30;
  const none = { finished, seconds: null, agentSeconds: null, untimed: 0, steps: [] };
  if (Date.parse(item.addedAt) < state.now - days * 86400000) return { ...none, kind: "old", days };
  if (!any) return { ...none, kind: "none" };
  const timed = done.filter((row) => row.seconds !== null);
  const merged = finished ? Math.max(0, ...facts.filter((fact) => fact.kind === "merged").map((fact) => Date.parse(fact.ts) || 0)) : 0;
  const kind = merged ? "merged" : finished ? "closed" : "since";
  // with no measured run and nothing at work the start is only a guess
  const start = timed.length || running.length ? startOf([...done, ...running]) : null;
  const builds = [...done, ...running].filter((row) => row.kind === "codex" || STEP.get(row.role) === "Building");
  const built = facts.filter((fact) => fact.kind === "built").map((fact) => Date.parse(fact.ts)).filter(Number.isFinite);
  const from = Math.min(startOf(builds) ?? Infinity, ...built);
  const checks = rows.filter((row) => row.kind === "check" && row.on === "github" && row.seconds !== null);
  return { kind, finished, seconds: start === null || kind === "closed" ? null : Math.max(0, Math.round(((merged || state.now) - start) / 1000)),
    agentSeconds: sum(timed, (row) => row.seconds), untimed: done.length - timed.length,
    steps: timed.length ? stepsOf(done, checks, from, tokens) : [], ...(tokens && done.length ? { tokens: tokensOf(done) } : {}) };
}

const rowsFor = (state, item) => keptCosts(state.store.dir, state.config, state.now).filter((row) => row.story === item.id);

/** The History rows alone */
function runsOf(state, item, job) {
  const own = stretches(state, item, job, rowsFor(state, item));
  return historyRuns(state, own.done, own.running, false);
}

function storyTime(state, item, facts, job) {
  const rows = rowsFor(state, item);
  const own = stretches(state, item, job, rows), tokens = tokensOn({ root: state.root, config: state.config });
  return { time: timeOf(state, item, facts, own, rows, tokens), runs: historyRuns(state, own.done, own.running, tokens) };
}
module.exports = { storyTime, runsOf };
