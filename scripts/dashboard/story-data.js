// The long story read for the window (#940): prompt, cumulative agent rows and the Codex job, beside the existing fields.
const { readCard } = require("../story/cards");
const { allAgentRuns } = require("./numbers");
const { codexOf } = require("./story-codex");
const { lifeOf, factsOf } = require("./story-life");
const { githubRepo } = require("./prs");
const { rowOf } = require("./rows");
const { flat } = require("./data");
const { counted } = require("./story-view");
const { partSteps } = require("../story/spec-parts");
const { resultOf } = require("./run-rows");
const { SPEC_FILE } = require("../story/spec-ready");
const { openProposals } = require("../story/needs-you");
const HISTORY = new Set(["tests-written", "built", "approved", "pr", "shipped", "look-asked", "look-ok", "merged", "closed", "hold", "unhold", "critiqued", "spec-agreed"]);
const outcome = (value) => ["CHANGES", "PARTIAL", "RED"].includes(value) ? "changes" : ["BLOCKED", "NEEDS_CONTEXT"].includes(value) ? "blocked" : "done";
const elapsed = (at, now) => Number.isFinite(Date.parse(at)) ? Math.max(0, Math.round((now - Date.parse(at)) / 1000)) : null;
const count = (n) => Number.isFinite(n) && n >= 0 ? n : null;

function promptOf(state, item, job) {
  const card = readCard(state.store.dir, item.id);
  if (item.hold || !["todo", "building"].includes(item.stage)) return null;
  if (item.stage === "building" && (!card || job || state.agents.some((one) => one.story === item.id))) return null;
  if (card?.for === "codex") return `trickster codex run ${item.id}`;
  const start = `Start story #${item.id} (${item.title}) with trickster: `;
  return start + (card ? `its job card is saved (trickster story card brief ${item.id}).` : `${item.route?.path === "tiny" ? "" : "spec first, "}then failing tests, then the build.`);
}

function runsOf(state, item, job) {
  const seen = new Set(), rows = [];
  const running = state.agents.filter((one) => one.story === item.id), runningIds = new Set(running.map((one) => one.agentId).filter(Boolean));
  const fresh = (at) => state.now - Date.parse(at) <= (state.config.state?.retentionDays ?? 30) * 86400000;
  for (const row of allAgentRuns(state.store.dir, state.now)) {
    if (row.story !== item.id || !fresh(row.at)) continue;
    const id = row.agentId || `${row.at}|${row.role}`;
    if (seen.has(id) || runningIds.has(id)) continue;
    seen.add(id);
    const t = row.tokens, input = count(t?.input), cache = count(t?.cacheWrite);
    rows.push({ role: row.role, at: row.at, seconds: count(row.seconds), outcome: outcome(row.outcome), read: input === null && cache === null ? null : (input ?? 0) + (cache ?? 0), written: count(t?.output) });
  }
  for (const agent of running) {
    rows.push({ role: agent.role, at: agent.since, seconds: elapsed(agent.since, state.now), outcome: "running", read: null, written: null });
  }
  if (job && fresh(job.finishedAt || job.startedAt)) rows.push({ role: "codex", at: job.startedAt, seconds: elapsed(job.startedAt, Date.parse(job.finishedAt) || state.now), outcome: job.state === "running" ? "running" : job.state === "red" ? "changes" : "done", read: null, written: null });
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

// The spec goes out as a bare file name the reports reader takes; a PR gets an address only for a number on a GitHub project.
function docsOf(state, item, facts) {
  const spec = String(facts.filter((one) => ["critiqued", "spec-agreed"].includes(one.kind) && one.data?.spec).sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts)).at(-1)?.data.spec ?? "");
  const number = item.link?.pr ?? null, repo = number !== null && /^\d+$/.test(String(number)) ? githubRepo(state.store.root, { fresh: true }) : null;
  return { spec: SPEC_FILE.test(spec) && !/[\\:]/.test(spec) ? spec.slice("docs/specs/".length) : null, branch: item.link?.branch ?? null,
    pr: number === null ? null : { number, url: repo ? `https://github.com/${repo}/pull/${number}` : null }, card: Boolean(readCard(state.store.dir, item.id)) };
}
const minute = (kind, at) => `${kind} ${Math.floor(Date.parse(at) / 60000)}`;
function historyOf(item, facts) {
  const logged = new Set((item.log || []).map((one) => minute(one.kind, one.at)));
  return facts.filter((one) => HISTORY.has(one.kind) && !logged.has(minute(one.kind, one.ts))).sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts)).slice(0, 50)
    .map((one) => ({ kind: one.kind, by: one.by, at: one.ts }));
}

/** Quick look's steps: what the record counts, without the parts (they stand in their own group) */
function checklistOf(item) {
  const parts = new Set(partSteps(item));
  return counted(item).filter((step) => !parts.has(step)).map((step) => ({ text: step.text, done: Boolean(step.done) }));
}

const MERGED = /^Merged from #(\d+): (.*)/;
/** { own, others }: the details without the blocks an older version wrote into them, and the stories put into this one */
function othersOf(state, item) {
  const blocks = String(item.details ?? "").split(/\n\n(?=Merged from #\d+: )/), others = new Map();
  for (const one of state.list.items) {
    if (one.resolution?.kind !== "put into" || String(one.resolution.to).replace(/^[a-z]-/, "") !== String(item.id)) continue;
    const whole = state.store.whole(one);
    others.set(one.id, { id: one.id, title: one.title, text: whole.details || whole.gist || "" });
  }
  for (const block of blocks) {
    const [head, ...rest] = block.split("\n"), found = MERGED.exec(head);
    if (found && !others.has(Number(found[1]))) others.set(Number(found[1]), { id: Number(found[1]), title: found[2], text: rest.join("\n") });
  }
  return { own: blocks.filter((block) => !MERGED.test(block)).join("\n\n"), others: [...others.values()] };
}

/** A finished story has no record: the newest kept check of its branch that ran to an end */
function lastCheckOf(state, item) {
  const branch = item.link?.branch;
  if (item.stage !== "done" || !branch) return undefined;
  const run = state.checks.find((one) => one.branch === branch && ["passed", "failed"].includes(resultOf(one, state.now)));
  if (!run) return undefined;
  const failed = run.lanes.filter((lane) => lane.status === "red");
  return { state: resultOf(run, state.now), done: run.lanes.filter((lane) => ["green", "skipped"].includes(lane.status)).length, all: run.lanes.length,
    ...(failed.length ? { failed: failed.length, part: failed[0].name } : {}), at: run.at, run: run.id, from: "pc" };
}

function storyData(state, item) {
  item = state.store.whole(item); // a long-done story's texts come back from the archive (#1175)
  const facts = factsOf(state, item);
  const job = state.jobs.find((one) => one.id === item.id && Number.isFinite(Date.parse(one.startedAt)));
  return { id: item.id, ...(item.archived ? { textMissing: "archived text not found" } : {}), row: rowOf(flat(item)), title: item.title, life: lifeOf(state, item), details: item.details, doneWhen: item.doneWhen, steps: item.steps, checklist: checklistOf(item), log: item.log, resolution: item.resolution, note: item.note, mergedFrom: item.mergedFrom,
    track: (state.plan.tracks || []).find((one) => one.id === item.track)?.name, // a finished story has no record on the page
    prompt: promptOf(state, item, job), runs: runsOf(state, item, job), codex: codexOf(job),
    ...othersOf(state, item), lastCheck: lastCheckOf(state, item),
    docs: docsOf(state, item, facts), facts: historyOf(item, facts), proposals: openProposals(item).map(({ text, at }) => ({ text, at })) };
}
module.exports = { storyData, promptOf, runsOf };
