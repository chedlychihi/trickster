// The long story read for the window (#940): prompt, cumulative agent rows and the Codex job, beside the existing fields.
const { readCard } = require("../story/cards");
const { allAgentRuns } = require("./numbers");
const { codexOf } = require("./story-codex");
const { storyDocuments, specText } = require("./documents");
const { historyRows, aboutSpec, filed } = require("./plain-words");
const { lifeOf, factsOf } = require("./story-life");
const { githubRepo } = require("./prs");
const { rowOf } = require("./rows");
const { flat } = require("./data");
const { counted, viewsOf } = require("./story-view");
const { needsList } = require("./needs");
const { repeatsTitle, sentences, headText, clean } = require("../story/text");
const { shownQuestion, askLine, isOpenStep } = require("../story/steps");
const { partSteps } = require("../story/spec-parts");
const { resultOf } = require("./run-rows");
const { cardParts } = require("../story/print");
const { AGENT_REPORT } = require("../story/migrate-steps");
const { SPEC_FILE } = require("../story/spec-ready");
const { openProposals } = require("../story/needs-you");
const HISTORY = new Set(["tests-written", "built", "approved", "pr", "shipped", "look-asked", "look-ok", "look-standing", "merged", "closed", "hold", "unhold", "critiqued", "spec-agreed"]);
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
    rows.push({ role: row.role, at: row.at, seconds: count(row.seconds), outcome: outcome(row.outcome), ...(row.plain ? { plain: row.plain } : {}), read: input === null && cache === null ? null : (input ?? 0) + (cache ?? 0), written: count(t?.output), ...(row.line ? { line: row.line } : {}) });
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
  return facts.filter((one) => HISTORY.has(one.kind) && !logged.has(minute(one.kind, one.ts))).sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts))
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

function standsOf(state, item, spec) {
  const stage = viewsOf(state)[item.id]?.stage, finished = item.stage === "done" || !stage;
  const words = finished ? (item.resolution && item.resolution.kind !== "done" ? "Closed, not built." : "Finished.")
    : needsList(state).some((one) => one.id === item.id) ? "It waits for you."
    : item.hold || item.stage === "hold" ? "On hold."
    : ["inbox", "todo"].includes(stage) ? "Not started." : "In progress.";
  return `${words}${!finished && !spec ? " The parts come with the spec." : ""}`;
}

// Tables and lists belong in notes, even when they start the filed text.
function filedWhat(text) {
  const prose = [];
  for (const line of text.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) {
    if (/^\s*(?:\||[-*+]\s|\d+[.)]\s|#{1,6}\s|>|```|~~~|[-*_]{3,}\s*$)/.test(line)) break;
    prose.push(line);
  }
  return sentences(clean(prose.join(" "))).slice(0, 2).join(" ");
}

/** Only the new filed-text row is shortened; the current window still needs the whole description. */
function describe(state, item, own, spec, lines) {
  const text = spec ? specText(state, item, spec) : "";
  const known = (value) => String(value ?? "").trim() && !repeatsTitle(value, item) ? value : "";
  const about = known(item.about), summary = aboutSpec(text), fallback = known(summary);
  const fromFiled = known(own) ? known(filed(own, item.title)) : "", description = about || fallback || fromFiled;
  const defaults = !about || about === summary, split = about && about !== summary && sentences(about).length === 2 ? sentences(about) : [];
  const short = filedWhat(fromFiled), cut = !about && !fallback && Boolean(fromFiled) && short !== description;
  const feature = aboutSpec(`Feature: ${headText(text, "Feature")}`), goal = aboutSpec(`Goal: ${headText(text, "Goal")}`);
  const fields = { what: known(headText(text, "What it is")) || (defaults && known(feature)) || (!split.length && (cut ? short : description)),
    why: known(headText(text, "Why")) || (defaults && known(goal)) || split[0], how: known(headText(text, "How it works for you")),
    changes: known(headText(text, "What changes")) || split[1], ...(!lines.length ? { stands: standsOf(state, item, spec) } : {}) };
  const notes = known(item.details) && ((item.details.trim() !== description && own.trim() !== description) || (!about && !fallback && Boolean(fromFiled) && fields.what !== description));
  return { own: description, ...(notes ? { notes: item.details } : {}), explain: Object.fromEntries(Object.entries(fields).filter(([, value]) => value)) };
}

/** A finished story has no record: the newest kept try of its branch that ran to an end, this PC's or GitHub's */
function lastCheckOf(state, item) {
  const { branch, pr } = item.link || {};
  if (item.stage !== "done" || !(branch || pr)) return undefined;
  const got = require("./github-runs").keptRuns(state.root, state.store.dir, state.now, githubRepo(state.root));
  const hub = require("./check-days").triesOfGithub(state, got).filter((one) => !one.main && ((branch && one.branch === branch) || (pr && one.pr === pr)))
    .filter((one) => one.parts.some((part) => part.status === "green" || part.status === "red")).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  let run = branch && state.checks.find((one) => one.branch === branch && ["passed", "failed"].includes(resultOf(one, state.now)));
  if (hub && (!run || Date.parse(hub.at) > Date.parse(run.at))) run = { id: hub.id, at: hub.at, lanes: hub.parts, from: "github" };
  if (!run) return undefined;
  const failed = run.lanes.filter((lane) => lane.status === "red");
  return { state: run.from ? (failed.length ? "failed" : "passed") : resultOf(run, state.now), done: run.lanes.filter((lane) => ["green", "skipped"].includes(lane.status)).length, all: run.lanes.length,
    ...(failed.length ? { failed: failed.length, part: failed[0].name } : {}), at: run.at, run: run.id, from: run.from || "pc" };
}

/** The window's task lines, moved ones kept, with waiting questions; work still names the agent from the job card's part. */
function linesOf(state, item, job) {
  const card = readCard(state.store.dir, item.id), named = cardParts(card?.text), who = card?.for === "codex" ? "codex" : "builder";
  const agent = who === "codex" && job?.state === "running" ? { role: who, since: job.startedAt } : state.agents.find((one) => one.story === item.id && one.role === who);
  const titleOf = (id) => state.list.items.find((one) => one.id === id)?.title;
  const partOf = (text) => /^Part ([^\s:]+):/.exec(text)?.[1], top = shownQuestion(item);
  const needs = String(state.needsOf(item.id) || "").split("\n");
  const questions = (item.steps || []).filter((step) => step.type === "question" && isOpenStep(step) && needs.some((line) => line.startsWith(askLine(step.id))))
    .sort((a, b) => (b.id === top?.id) - (a.id === top?.id)); // the head's question takes its part's line first
  const waiting = (step) => ({ asks: step.text.replace(/^Part [^\s:]+:\s*/, ""), ...(step.id === top?.id ? { top: true } : {}) });
  const steps = (item.steps || []).filter((step) => (step.type ?? "task") === "task" && !AGENT_REPORT.test(String(step.text).trim()) && (!step.resolution || ["done", "moved"].includes(step.resolution.kind)));
  const repo = steps.some((step) => step.commit) ? githubRepo(state.store.root, { fresh: true }) : null;
  const used = new Set();
  const lines = steps.map(({ id, text, done, doneBy, commit, from, movedTo, resolution }) => {
    const part = partOf(text), open = !done && !resolution && movedTo === undefined;
    const question = open && part && questions.find((one) => !used.has(one.id) && partOf(one.text) === part);
    if (question) used.add(question.id);
    const to = movedTo ?? (resolution?.kind === "moved" ? resolution.to : undefined), works = !done && agent && named.includes(part);
    const sha = /^[0-9a-f]{7,40}$/.test(commit ?? "") ? commit : undefined;
    return { id, text, ...(part ? { part } : {}), ...(question ? waiting(question) : {}), done: Boolean(done), doneBy, commit: sha, commitUrl: sha && repo ? `https://github.com/${repo}/commit/${sha}` : undefined,
      from, fromTitle: from === undefined ? undefined : titleOf(from), movedTo: to, movedTitle: to === undefined ? undefined : titleOf(to),
      agent: works ? { role: agent.role, seconds: elapsed(agent.since, state.now) } : undefined };
  });
  return [...lines, ...questions.filter((one) => !used.has(one.id)).map((step) => ({ id: step.id, text: step.text, done: false,
    ...(partOf(step.text) ? { part: partOf(step.text) } : {}), ...waiting(step) }))];
}

function storyData(state, item) {
  item = state.store.whole(item); // a long-done story's texts come back from the archive (#1175)
  const facts = factsOf(state, item);
  const job = state.jobs.find((one) => one.id === item.id && Number.isFinite(Date.parse(one.startedAt)));
  const docs = docsOf(state, item, facts), others = othersOf(state, item), listed = historyOf(item, facts);
  const lines = linesOf(state, item, codexOf(job));
  const titleOf = (id) => state.list.items.find((one) => one.id === id)?.title;
  return { id: item.id, ...(item.archived ? { textMissing: "archived text not found" } : {}), row: rowOf(flat(item)), title: item.title, life: lifeOf(state, item), details: item.details, doneWhen: item.doneWhen, steps: item.steps, checklist: checklistOf(item), log: item.log, resolution: item.resolution, note: item.note, mergedFrom: item.mergedFrom,
    track: (state.plan.tracks || []).find((one) => one.id === item.track)?.name, // a finished story has no record on the page
    prompt: promptOf(state, item, job), runs: runsOf(state, item, job), codex: codexOf(job),
    lines, ...others, ...describe(state, item, others.own, docs.spec, lines.filter((one) => !others.others.some((other) => other.id === one.from))), lastCheck: lastCheckOf(state, item),
    docs, documents: storyDocuments(state, item, facts, docs.spec), facts: listed, history: historyRows(item, listed, titleOf), proposals: openProposals(item).map(({ text, at }) => ({ text, at })) };
}
module.exports = { storyData, promptOf, runsOf };
