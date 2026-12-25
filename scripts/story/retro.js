// The retro (spec round 1: "estimates + retro"): gather what was built and how into one file (the lenses, no
// judgement), keep the report of exactly 5 findings with its trend against the last retro, its page (one self-contained
// HTML file) and turn the picked findings into stories. When one is due: roles-due.js.
// The retro agent reads the gathered file and writes the findings; nothing here edits code.
//   trickster story retro gather [--since YYYY-MM-DD] | report --findings <file> [--date YYYY-MM-DD]
//   trickster story retro page --report <file> [--out <file.html>] | pick --report <file> --ids f1,f3
// Files in <state>/retros/ (the last 12 reports kept; gathered.json whole, to-read.json the role's short one). Tests: test/story/phase3-stories.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { readJson, writeJson } = require("../lib/artifacts");
const { ghJson } = require("../lib/gh");
const lenses = require("./retro-lenses");
const Facts = require("./facts");
const { addStory } = require("./stories");

const SECTIONS = ["lifecycle", "parallelism", "kept", "missing", "inconsistencies"];
const FINDINGS = 5;
const KEEP = 12;
const NONE = "none found";
const DAY = 86400000;
// The numbers where more is better (the rest: fewer is better)
const MORE_IS_BETTER = new Set(["mergesPerDay", "releasesPerWeek", "throughput", "buildersMax", "buildersAvg"]);

const hasEvidence = (evidence) => (Array.isArray(evidence) ? evidence.length > 0 : Boolean(String(evidence || "").trim()));

/** The refusal of a findings file, or null: 5 findings with evidence and a proposal, each section a list of { line, evidence } ("none found" needs none) */
function valid(findings, sections) {
  if (!Array.isArray(findings) || findings.length !== FINDINGS) return `A report has exactly ${FINDINGS} findings`;
  const bad = findings.findIndex((one) => !Array.isArray(one?.evidence) || !one.evidence.length || !String(one.proposal || "").trim());
  if (bad >= 0) return `Finding ${bad + 1} needs its evidence and a proposal`;
  if (new Set(findings.map((one) => one.id)).size !== findings.length) return "A report's finding ids are unique (pick names them)";
  if (!sections || typeof sections !== "object") return `A report has its ${SECTIONS.length} sections: ${SECTIONS.join(", ")}`;
  for (const name of SECTIONS) {
    const lines = sections[name];
    if (!Array.isArray(lines)) return `Section ${name} is absent`;
    if (!lines.length) return `Section ${name} is empty: its one line says "${NONE}"`;
    const open = lines.findIndex((one) => !String(one?.line || "").trim() || (one.line.trim() !== NONE && !hasEvidence(one.evidence)));
    if (open >= 0) return `Section ${name}, line ${open + 1}: a line needs its text and its evidence (a number, file:line or PR)`;
  }
  return null;
}

/** Each number against the last retro's: better | worse | same | new */
const trend = (now, before) => Object.fromEntries(Object.entries(now || {}).map(([key, value]) => {
  if (!before || typeof before[key] !== "number") return [key, "new"];
  if (value === before[key]) return [key, "same"];
  return [key, (value < before[key]) !== MORE_IS_BETTER.has(key) ? "better" : "worse"];
}));

/** Last retro's picks [{ id, metric }]: helped when the number they aimed at got better */
const picksHelped = (picks, now, before) => (picks || []).map((pick) => ({ id: pick.id, helped: Boolean(before) && trend({ [pick.metric]: now?.[pick.metric] }, before)[pick.metric] === "better" }));

const escape = (text) => String(text ?? "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);

/** The report page: one self-contained HTML file (per finding: title, trend, evidence, the proposed change and its gain) */
function pageOf(report) {
  const finding = (one, at) => `<section class="card"><h2>${at + 1}. ${escape(one.title)} <span class="trend ${escape(one.trend)}">${escape(one.trend || "")}</span></h2>
<h3>Evidence</h3><ul>${(one.evidence || []).map((line) => `<li>${escape(line)}</li>`).join("")}</ul><h3>Proposed change</h3><p>${escape(one.proposal)}</p>${one.gain ? `<p class="gain">Expected gain: ${escape(one.gain)}</p>` : ""}</section>`;
  const section = (name) => `<section class="card"><h2>${name[0].toUpperCase()}${name.slice(1)}</h2><ul>${(report.sections?.[name] || []).map((one) => `<li>${escape(one.line)}${one.evidence ? ` <span class="evidence">(${escape([].concat(one.evidence).join("; "))})</span>` : ""}</li>`).join("")}</ul></section>`;
  const numbers = Object.entries(report.numbers || {}).map(([key, value]) => `<li>${escape(key)}: ${escape(value)} <span class="trend ${escape(report.trend?.[key])}">${escape(report.trend?.[key] || "")}</span></li>`).join("");
  const helped = report.picksHelped?.length ? `<p>Last retro's picks: ${report.picksHelped.map((pick) => `${escape(pick.id)} ${pick.helped ? "helped" : "did not help (yet)"}`).join(", ")}.</p>` : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Retro ${escape(report.date)}</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 760px; margin: 2rem auto; padding: 0 1rem; color: #1d1d1f; background: #fafaf7; }
  h2 { font-size: 1.15rem; margin-bottom: .25rem; } h3 { font-size: .8rem; text-transform: uppercase; color: #555; margin: .8rem 0 .2rem; }
  .card { background: #fff; border: 1px solid #e3e3dc; border-radius: 8px; padding: .8rem 1.1rem; margin: 1rem 0; }
  .trend { font-size: .75rem; padding: .1rem .5rem; border-radius: 999px; background: #eee; margin-left: .4rem; }
  .trend.better { background: #d8f0dc; } .trend.worse { background: #f6d8d4; } .gain { color: #2a6b3a; } .evidence { color: #555; font-size: .85rem; }
</style></head><body>
<h1>Retro ${escape(report.date)}</h1>
<p>The 5 changes that would save the most time, tokens or failures. The retro changes nothing itself: pick which become stories.</p>
${helped}
${(report.findings || []).map(finding).join("\n")}
${SECTIONS.map(section).join("\n")}
<h3>Numbers</h3><ul>${numbers}</ul>
</body></html>
`;
}

// ---------- the command line (trickster story retro …)

const retrosIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort() : []);
const localDay = (time) => { const day = new Date(time); return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`; };

/** Is `file` on the base, the story's branch or the checkout's own head? */
function committed(store, item, file) {
  const { mainCheckout } = require("../lib/main-checkout");
  const base = store.config.branches.base, branch = item?.link?.branch;
  const refs = ["HEAD", base, `origin/${base}`, ...(branch ? [branch, `origin/${branch}`] : [])];
  return [store.root, mainCheckout(store.root)].some((cwd) => refs.some((ref) => spawnSync("git", ["cat-file", "-e", `${ref}:${file}`], { cwd, windowsHide: true, timeout: 60000 }).status === 0));
}

/** `retro close <id>.r<n> --home "<file or #story>" | --reason "<text>"` */
function closeLesson(store, id, n, given, { out, fail }) {
  const [key, value] = Object.entries(given).find(([, text]) => text) || [];
  if (!value || value.startsWith("--") || value.length > 200 || (given.home && given.reason)) return fail(`trickster story retro close ${id}.r${n} needs --home "<file or #story>" or --reason "<text>" (at most 200 characters)`);
  if (key === "home") {
    const list = store.read(), story = /^#(\d+)$/.exec(value);
    const home = story && list.items.find((item) => item.id === Number(story[1]));
    if (story && !home) return fail(`--home: no story ${value}`);
    if (story && home.id === Number(id)) return fail(`--home: ${value} is the lesson's own story`);
    if (["wont-do", "dropped"].includes(home?.resolution?.kind)) return fail(`--home: ${value} was dropped`);
    if (!story && !committed(store, list.items.find((item) => item.id === Number(id)), value.replace(/\\/g, "/"))) return fail(`--home: ${value} is not committed on the base or the story's branch`);
  }
  const done = require("./retro-log").closeLesson(store, id, n, { [key]: value });
  if (done.error) return fail(done.error);
  out(`Lesson ${id}.r${n} closed: ${value}`);
  return 0;
}

function run(args, store, { env = process.env, out = console.log, err = console.error, caller = () => env.TRICKSTER_AGENT } = {}) {
  const option = (name) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
  const dir = path.join(store.dir, "retros");
  const fail = (line) => { err(line); return 1; };
  const now = store.now();
  switch (args[0]) {
    case "gather": {
      const since = option("--since") || retrosIn(dir).at(-1)?.slice(0, 10) || new Date(now - 7 * DAY).toISOString().slice(0, 10);
      let prs = [];
      try { prs = (ghJson(["pr", "list", "--state", "merged", "--limit", "200", "--json", "number,title,createdAt,mergedAt,baseRefName"], { env }) || []).map(({ baseRefName, ...one }) => ({ ...one, base: baseRefName })); } catch (error) { err(`Merged PRs not read from GitHub: ${error.message}`); }
      const read = store.read();
      // a story finished in the period may be archived already, when the last retro is older than archiveDays
      const list = { ...read, items: read.items.map((item) => (item.archived && lenses.inPeriod(item.doneAt || item.resolution?.at, since) ? store.whole(item) : item)) };
      const { facts } = Facts.readFacts(store.factsFile);
      const gathered = {
        since, gatheredAt: new Date(now).toISOString(),
        lifecycle: lenses.gatherLifecycle(list.items, { since }),
        parallelism: lenses.gatherParallelism({ stories: list.items, facts, since, now, clone: store.clone() }),
        delivery: lenses.gatherDelivery({ prs, stories: list.items, facts, since, now, live: store.config.branches.live, base: store.config.branches.base, runs: require("../lib/runs").read(path.join(store.dir, "runs.jsonl")) }),
        forced: require("./check-invariants").forcedFacts(facts.filter((one) => lenses.inPeriod(one.ts, since)), store.clone()),
        stories: { needsYou: list.items.filter((item) => item.needs && item.stage !== "done").map((item) => item.id), reopened: list.items.filter((item) => item.reopened > 0).map((item) => item.id),
          playbookFixes: list.items.flatMap((item) => (item.log || []).filter((entry) => entry.kind === "decision" && /^Playbook:/.test(entry.text) && lenses.inPeriod(entry.at, since)).map((entry) => ({ id: item.id, text: entry.text }))) },
      };
      const { delivery, parallelism, lifecycle } = gathered;
      gathered.numbers = { mergesPerDay: delivery.mergesPerDay, releasesPerWeek: delivery.releasesPerWeek, leadMedian: delivery.lead.median, changeFailurePct: delivery.changeFailurePct, restoreMinutes: delivery.restoreMinutes,
        wipMax: delivery.wip.max, throughput: delivery.throughput, readyWaitMax: parallelism.readyWaitMax, buildersMax: parallelism.builders.max, buildersAvg: parallelism.builders.avg,
        medianTotal: lifecycle.medianTotal, reopened: gathered.stories.reopened.length, playbookFixes: gathered.stories.playbookFixes.length };
      const intake = require("./retro-log");
      gathered.problems = intake.openProblems(list.items);
      gathered.automatic = intake.automaticCounts(list.items, (at) => lenses.inPeriod(at, since));
      gathered.oldProblemStories = intake.oldProblemStories(list.items);
      Object.assign(gathered.numbers, { problems: gathered.problems.length, problemRepeats: gathered.problems.reduce((sum, one) => sum + one.count, 0) });
      const findingIdeas = require("./findings").counts(facts, since, now);
      Object.assign(gathered.numbers, findingIdeas);
      const file = option("--out") || path.join(dir, "gathered.json");
      writeJson(file, gathered);
      // #1190: the retro role's file: the same content, the problems grouped, short enough to read
      const toRead = path.join(dir, "to-read.json");
      writeJson(toRead, { ...gathered, problems: intake.problemGroups(gathered.problems) });
      out(`Gathered since ${since}: ${lifecycle.merged.length} stories done, ${delivery.merged} merged PRs -> ${file}, ${gathered.problems.length} open problems`);
      if (gathered.problems.length) out(`Open lessons: ${gathered.problems.map((one) => one.lesson).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).join(" ")}`);
      out(`To read: ${toRead}`);
      out(`expired: ${findingIdeas.expired}, promoted: ${findingIdeas.promoted}`);
      return 0;
    }
    case "report": {
      const input = readJson(option("--findings") || "", null);
      const problem = input ? valid(input.findings, input.sections) : "No findings file (--findings)";
      if (problem) return fail(problem);
      const date = option("--date") || localDay(now);
      const before = retrosIn(dir).filter((name) => name < `${date}.json`).at(-1);
      const previous = before ? readJson(path.join(dir, before), null) : null;
      const numbers = input.numbers || {};
      const gatheredFile = readJson(option("--gathered") || path.join(dir, "gathered.json"), null);
      const problems = (gatheredFile?.problems || []).map(({ story, signal, subject, at, count, lastAt }) => ({ story, signal, subject, at, count, lastAt }));
      const report = { date, gatheredAt: gatheredFile?.gatheredAt || null, problems, findings: input.findings, sections: Object.fromEntries(SECTIONS.map((name) => [name, input.sections[name]])), numbers,
        trend: trend(numbers, previous?.numbers), picksHelped: picksHelped(previous?.picks, numbers, previous?.numbers || null), picks: [] };
      const file = path.join(dir, `${date}.json`);
      writeJson(file, report);
      for (const name of retrosIn(dir).slice(0, -KEEP)) fs.rmSync(path.join(dir, name));
      out(`Retro ${date}: ${report.findings.length} findings -> ${file}`);
      return 0;
    }
    case "page": {
      const report = readJson(option("--report") || "", null);
      if (!report) return fail("No report file (--report)");
      const file = option("--out") || path.join(dir, `retro-${report.date}.html`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, pageOf(report));
      out(`Report page -> ${file}`);
      return 0;
    }
    case "pick": {
      const file = option("--report");
      const report = readJson(file || "", null);
      if (!report) return fail("No report file (--report)");
      const ids = String(option("--ids") || "").split(",").map((id) => id.trim()).filter(Boolean);
      const chosen = ids.map((id) => report.findings.find((one) => one.id === id));
      if (!ids.length || chosen.includes(undefined)) return fail(`Pick finding ids of the report: ${report.findings.map((one) => one.id).join(", ")}`);
      for (const one of chosen) {
        const title = one.proposal.length > 120 ? `${one.proposal.slice(0, 117)}...` : one.proposal;
        const details = [`Retro ${report.date}: ${one.title}`, "Evidence:", ...one.evidence.map((line) => `- ${line}`), one.gain ? `Expected gain: ${one.gain}` : "", title === one.proposal ? "" : `Proposal: ${one.proposal}`].filter(Boolean).join("\n");
        const added = store.change((list) => addStory(list, { title, details }, { by: "claude", now }));
        if (added.error) return fail(added.error);
        out(`Story #${added.item.id}: ${title}`);
      }
      writeJson(file, { ...report, picks: chosen.map((one) => ({ id: one.id, metric: one.metric })) });
      return 0;
    }
    case "log": {
      const { SIGNALS, recordProblems } = require("./retro-log");
      const signal = option("--signal");
      const missing = ["--signal", "--subject", "--evidence"].filter((name) => !option(name));
      if (missing.length) return fail(`A retro entry needs ${missing.join(", ")}: trickster story retro log [<id>] --signal <signal> --subject <what> --cause "<text>" --evidence "<text>"`);
      if (!SIGNALS.includes(signal)) return fail(`A signal is one of: ${SIGNALS.join(", ")}`);
      const agent = caller(); // env or the call log: a subagent is known by either
      if (agent && signal !== "correction") return fail(`trickster story retro log: a subagent writes only correction entries; ${signal} belongs to its hook or tool`);
      const by = agent || "claude";
      const done = recordProblems(store, [{ story: args[1] && !args[1].startsWith("--") ? args[1] : null, signal, subject: option("--subject"), cause: option("--cause") || signal, evidence: option("--evidence"), by }]);
      if (done.error) return 1;
      out(`Retro entry recorded: ${signal} ${option("--subject")}${done.lessons?.length ? ` (lesson ${done.lessons.join(", ")})` : ""}`);
      return 0;
    }
    case "close": {
      if (caller()) return fail("trickster story retro close: only the main conversation closes problems (a subagent never does)");
      const lesson = /^#?(\d+)\.r(\d+)$/.exec(args[1] || "");
      if (lesson) return closeLesson(store, lesson[1], Number(lesson[2]), { home: option("--home"), reason: option("--reason") }, { out, fail });
      const report = readJson(option("--report") || "", null);
      if (!report?.date) return fail("No report file (--report)");
      const done = require("./retro-log").close(store, report);
      if (done.error) return fail(done.error);
      out(`Retro ${report.date}: ${done.closed} problems closed, ${done.left} left open (not cited by a finding, or repeated after the gather)`);
      return 0;
    }
    default: return fail("Usage: trickster story retro gather | report --findings <file> | page --report <file> | pick --report <file> --ids f1,f3 | log [<id>] --signal <s> --subject <s> --cause <text> --evidence <text> | close --report <file>");
  }
}

module.exports = { SECTIONS, valid, trend, picksHelped, pageOf, run };
