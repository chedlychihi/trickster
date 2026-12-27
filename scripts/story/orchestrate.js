// The orchestrator's check (skill orchestrate: session start, every completion notice, the line reached): every story
// the list no longer tells the truth about, ships first, each with its fix, then the view of `story status`. Also the
// status line (the line's goal, count and next story). Run by `trickster story orchestrate` under the clone's
// coordinator lock (one orchestrator reconciles at a time). Tests: test/story/phase4-tests-first.test.js.
const { oneLine } = require("./text");
const { aboveLine, countOf } = require("./one-list");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { ghJson } = require("../lib/gh");
const { acquireCoordinator } = require("../lib/coordinator");
const { remoteBase } = require("../lib/branches");
const Facts = require("./facts");
const { localIdOf, closeSettled } = require("./sync");
const { awayPlan, openProposals } = require("./needs-you");
const { readOpenIssues, unlinkedIssues, GH_UNREADABLE } = require("./issue-intake");

const HOUR = 3600000;
const DAY = 24 * HOUR;
const SHIPPING = ["building", "checks", "look", "merge"];
const WORKING = require("./checkpoint").LIVE_STAGES;
const ORDER = ["ready-to-ship", "merged-not-moved", "agent-silent", "work-not-started", "stalled"];
const FIX = "trickster story orchestrate --fix";
const age = (iso, now) => (iso ? now - Date.parse(iso) : Infinity);

/**
 * The left-out stories, ships first. stories: the open ones; branches: [{ name, ahead }] (commits over the base);
 * prs: gh's [{ number, state, headRefName, baseRefName, isDraft }]; built: the ids with a built fact → [{ id, kind, text, fix }].
 * A round (stories sharing a branch) is one line; a story whose agent gave news in 2 h is being worked on
 */
function leftOut({ stories, branches = [], prs = [], built = new Set(), shipped = new Set(), now = Date.now() }) {
  const found = [];
  const ahead = new Map(branches.map((branch) => [branch.name, branch.ahead]));
  const lastNews = (story) => Math.min(age(story.agentAt, now), ...[...(story.steps || []), ...(story.log || [])].map((one) => age(one.at, now)));
  const roundOf = (story) => (story.link?.branch ? stories.filter((other) => other.id !== story.id && other.link?.branch === story.link.branch) : []);
  const round = (story) => { const others = roundOf(story); return others.length ? ` (round: ${others.map((other) => `#${other.id}`).join(", ")})` : ""; };
  const flagged = new Set();
  for (const story of stories) {
    if (story.agent && lastNews(story) <= 2 * HOUR) continue;
    const branch = story.link?.branch || null;
    const pr = prs.find((one) => (story.link?.pr ? one.number === story.link.pr : branch && one.headRefName === branch)) || null;
    const isAhead = Boolean(branch) && (ahead.get(branch) || 0) > 0;
    const once = (entry) => { if (!flagged.has(branch)) { flagged.add(branch); found.push(entry); } };
    // Shippable only once the builder said so (a built fact, any story of the round): a branch holding only the failing tests is ahead too
    const done = isAhead && [story, ...roundOf(story)].some((one) => built.has(one.id));
    if (pr?.state === "MERGED" && story.specsPr !== pr.number && story.stage !== "done") {
      found.push({ id: story.id, kind: "merged-not-moved", text: `#${story.id} ${story.title}: PR #${pr.number} merged${pr.baseRefName ? ` into ${pr.baseRefName}` : ""}, story still ${story.stage}`, fix: `trickster story watch --once (or ${FIX})` });
    } else if (done && (!pr || (pr.isDraft && !shipped.has(pr.number))) && SHIPPING.includes(story.stage)) {
      once({ id: story.id, kind: "ready-to-ship", text: `#${story.id} ${story.title}: built on ${branch}, ${pr ? `draft PR #${pr.number}` : "no PR"}${story.route ? `, route ${story.route.path}` : ""}${round(story)}`, fix: "ship it (skill ship-a-branch), then trickster story fact <id> shipped --data '{\"pr\":<n>}'" });
    } else if (isAhead && ["todo", "inbox"].includes(story.stage)) {
      once({ id: story.id, kind: "work-not-started", text: `#${story.id} ${story.title}: commits on ${branch}, story still ${story.stage}${round(story)}`, fix: `the fact of what happened (trickster story fact ${story.id} tests-written|built …) and a step where it is` });
    } else if (story.agent && lastNews(story) > 2 * HOUR) {
      found.push({ id: story.id, kind: "agent-silent", text: `#${story.id} ${story.title}: ${story.agent} on it, no news for ${Math.round(lastNews(story) / HOUR)} h`, fix: `ask the agent, else trickster story fact ${story.id} agent-stopped --data '{"role":"${story.agent}"}' and a step "where it stopped"` });
    } else if (!story.agent && !story.needs && WORKING.includes(story.stage) && age(story.stageAt || story.addedAt, now) > 12 * HOUR && age(story.updatedAt, now) > 12 * HOUR) {
      found.push({ id: story.id, kind: "stalled", text: `#${story.id} ${story.title}: ${story.stage} for ${Math.round(age(story.stageAt || story.addedAt, now) / HOUR)} h, nobody on it`, fix: `start it, or a step says where it stopped (trickster story step ${story.id} "…")` });
    }
  }
  return found.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** The process lines: a hook that failed in the last day, a merge that overrode a manual stage in the last day */
function processWarnings({ stories = [], facts = [], now = Date.now() } = {}) {
  const lines = facts.filter((one) => one.kind === "hook-failed" && age(one.ts, now) <= DAY).map((one) => `Hook failed: ${one.data?.hook || "?"}: ${one.data?.error || "?"}`);
  for (const story of stories) {
    const note = (story.log || []).filter((one) => one.kind === "report" && age(one.at, now) <= DAY && /^auto: (?:merged|closed): overrode\b/.test(String(one.text))).at(-1);
    if (note) lines.push(`#${story.id}: ${note.text.replace(/^auto: /, "")}`);
  }
  return [...new Set(lines)];
}

const cut = (text, max) => String(text ?? "").replace(/\s+/g, " ").slice(0, max).trim();
const shown = (text, max) => cut(oneLine(text), max);

/** The status line: "◆ <goal> · 38 of 50 · next: #<id> <title>"; "" without a line */
function batchLine(list) {
  if (!list?.line) return "";
  const { done, all } = countOf(list);
  const next = aboveLine(list).find((item) => !["done", "merge", "hold"].includes(item.stage));
  const head = [`◆ ${shown(list.line.goal || "Plan", 40)}`, `${done} of ${all}`];
  return [...head, ...(next ? [`next: #${next.id} ${shown(next.title, 32)}`] : [])].join(" · ");
}

/** git, gh and the facts of this clone: gh unreadable sets prsRead/issuesRead false, never "fine". */
function gather(store, { env = process.env, cwd = process.cwd() } = {}) {
  const git = (...args) => { try { return execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, timeout: 60000, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
  const base = store.config.branches.base;
  git("fetch", "--quiet", "origin");
  const refs = require("./view").readRefs(cwd, remoteBase(base)); // one git call for every branch (#914); null: the per-branch reads
  const branches = refs ? [...refs].filter(([ref]) => ref.startsWith("refs/heads/")).map(([ref, one]) => ({ name: ref.slice(11), ahead: one.ahead }))
    : git("for-each-ref", "--format=%(refname:short)", "refs/heads").split("\n").filter(Boolean)
      .map((name) => ({ name, ahead: Number(git("rev-list", "--count", `${remoteBase(base)}..${name}`)) || 0 }));
  let prs = [];
  let prsRead = true;
  try { prs = ghJson(["pr", "list", "--state", "all", "--limit", "200", "--json", "number,state,headRefName,baseRefName,isDraft,reviewDecision,statusCheckRollup"], { env, cwd }) || []; } catch { prsRead = false; }
  const { issues, issuesRead } = readOpenIssues({ env, cwd });
  const { facts } = Facts.readFacts(store.factsFile);
  const built = new Set(facts.filter((one) => one.kind === "built").map((one) => localIdOf(one, store.clone())).filter((id) => id !== null));
  const shipped = new Set(facts.filter((one) => one.kind === "shipped" && localIdOf(one, store.clone()) !== null).map((one) => one.data?.pr));
  return { branches, prs, prsRead, issues, issuesRead, facts, built, shipped };
}

/** A running dashboard or the loaded plugin older than main's pin, each a line with its fix (#293) */
async function staleLines(store, cwd, env) {
  const stale = require("../lib/stale");
  const record = require("../lib/artifacts").readJson(path.join(store.dir, "dashboard.json"), null, { warn: () => {} });
  const answer = record?.port && require("../lib/parent-watch").pidAlive(record.pid) ? await require("../dashboard/launch").ping(record.port, 20000, require("../dashboard/key").readKey(store.dir)) : null; // its pid is alive: wait for the answer, a loaded machine answers late
  const pin = stale.mainPin(cwd);
  return [answer ? stale.dashboardLine(answer.version, pin) : "", stale.pluginLine(store.dir, env?.TRICKSTER_LOADED, env?.TRICKSTER_RELOAD)].filter(Boolean);
}

/** What changed since `from` (iso), for the return from Away (#692): merges, PRs now waiting, new questions and
 * failures; never the backlog. gh is asked only when a PR was shipped or approved since then */
function awayLines(store, from, { env = process.env, cwd = process.cwd() } = {}) {
  const since = (iso) => Date.parse(iso) >= Date.parse(from);
  const recent = Facts.readFacts(store.factsFile).facts.filter((one) => since(one.ts));
  const { items } = store.read();
  const byId = new Map(items.map((item) => [item.id, item]));
  const name = (id) => `#${id} ${cut(byId.get(id)?.title, 60)}`;
  const of = (kinds) => recent.filter((one) => kinds.includes(one.kind)).map((one) => ({ ...one, id: localIdOf(one, store.clone()) })).filter((one) => one.id !== null);
  const lines = [];
  const section = (head, entries) => { if (entries.length) lines.push(head, ...[...new Set(entries)].map((one) => `  - ${one}`)); };
  lines.push(...require("./recap").returnLines(store, from, cwd)); // #1010: what is new, in place of the list of merges
  if (require("./spec-ready").modeOf(store, "staleSpecs") !== "warn") section("Skipped, stale spec:", require("./stale-specs").pending(store, items).map((one) => `${name(one.item.id)}: ${one.line}`));
  const shipped = of(["shipped", "pr", "approved"]).map((one) => ({ id: one.id, number: Number(one.data?.pr || byId.get(one.id)?.link?.pr) })).filter((one) => one.number > 0);
  if (shipped.length) {
    try {
      const { lookCalled } = require("../ship/accept"), all = Facts.readFacts(store.factsFile).facts; // #1265: a later call ends the approval
      const approved = new Set(of(["approved"]).map((one) => one.id).filter((id) => !lookCalled(all, [String(id), require("./clone").refOf(id, store.clone())], store.root)));
      const prs = (ghJson(["pr", "list", "--state", "open", "--limit", "200", "--json", "number,state,isDraft,reviewDecision,statusCheckRollup"], { env, cwd, timeout: 8000 }) || [])
        .map((pr) => ({ ...pr, reviewDecision: shipped.some((one) => one.number === pr.number && approved.has(one.id)) ? "APPROVED" : pr.reviewDecision }));
      const waiting = require("./needs-you").mergeable(prs, { list: store.config.prGate?.requiredChecks, repo: require("../dashboard/prs").githubRepo(cwd), shipped: new Set(of(["shipped"]).map((one) => one.data?.pr)) }).map((pr) => pr.number);
      section("PRs waiting for you:", shipped.filter((one) => waiting.includes(one.number)).map((one) => `PR #${one.number} (${name(one.id)})`));
    } catch { lines.push("! GitHub not readable: PRs waiting for you not checked"); }
  }
  section("New questions:", items.flatMap((item) => [
    ...(item.steps || []).filter((step) => step.type === "question" && !step.done && since(step.addedAt)),
    ...openProposals(item).filter((entry) => since(entry.at)),
  ].map((one) => `${name(item.id)}: ${cut(one.text, 120)}`)));
  const runs = require("../lib/runs").read(path.join(store.dir, "runs.jsonl")).filter((run) => ["check", "ship"].includes(run.kind));
  const redRuns = [...new Map(runs.map((run) => [`${run.kind} ${run.branch}`, run])).values()].filter((run) => run.status === "red" && since(run.at))
    .map((run) => `${run.kind} red on ${run.branch}: ${cut(run.red?.[0]?.lane || "red", 60)}`);
  section("New failures:", [...of(["red", "codex-red"]).map((one) => name(one.id)), ...redRuns, ...processWarnings({ facts: recent, now: store.now() })]);
  return lines.length ? ["While you were away:", ...lines] : ["Nothing happened while you were away."];
}

/** The weekly stop (this clone's) and the night run with its night cap, read fresh before each job (#1003) */
function limitLines(store, cwd) {
  const stop = store.config.modes.usageCap;
  return [`weekly stop: ${stop === "off" ? "off" : `${stop}%`} (modes.usageCap)`, require("../lib/switches").switchLine(cwd, "nightRun")];
}

/** `trickster story orchestrate [--fix] [--no-status] [--limits] [--ready]` → exit code */
async function main(rest, { store, env, out, cwd = process.cwd(), caller = () => env.TRICKSTER_AGENT }) {
  // first: nothing below may hide them. The session start (--no-status) leaves them out (its text budget): --limits is read before each job
  if (rest.includes("--limits") || !(rest.includes("--no-status") || rest.includes("--ready"))) for (const line of limitLines(store, cwd)) out(line);
  if (rest.includes("--limits")) return 0;
  if (rest.includes("--ready")) { for (const line of require("./ready-list").lines(store)) out(line); return 0; } // #1318: reads only, no lock
  let release;
  try { release = acquireCoordinator(path.join(store.dir, "coordinator.json")); } catch (error) { out(error.message); return 1; }
  try {
    const head = batchLine(store.read());
    if (head) out(head);
    const session = require("./handoffs").readSession(store.dir);
    for (const text of require("../lib/settings").notes(cwd)) out(text);
    const profile = require("../lib/workflow-mode").profileOf(cwd, store.config); // #1101
    for (const text of require("../lib/config-work").startLines(profile.agents)) out(text);
    for (const text of await staleLines(store, cwd, env)) out(text);
    const data = gather(store, { env, cwd });
    if (rest.includes("--fix")) for (const change of store.reconcile().changes || []) out(`fixed #${change.story}: ${change.field} ${change.old ?? "none"} → ${change.new ?? "none"} (${change.why})`);
    if (rest.includes("--fix")) store.change((current) => ({ status: 200, list: closeSettled(current, data.facts, store.clone()) }));
    const list = store.read();
    const view = { ...list.view, prs: { ...list.view?.prs, ...Object.fromEntries(data.prs.map((pr) => [pr.number, { state: pr.state, branch: pr.headRefName }])) } };
    const status = require("./cli-status").build(store, { max: 4000, snapshot: { list, view } });
    const drift = status.model.drift, merged = new Set(drift.filter((gap) => gap.gap === "merged-not-done").map((gap) => gap.id));
    const stories = list.items.filter((item) => item.stage !== "done");
    const ghRead = data.prsRead && data.issuesRead;
    if (!ghRead) out(`! ${GH_UNREADABLE}`);
    for (const warning of processWarnings({ stories, facts: data.facts, now: store.now() })) out(`! Process: ${warning}`);
    const unlinked = unlinkedIssues(data.issues, list.items);
    const found = [...leftOut({ ...data, stories, now: store.now() }).filter((item) => item.kind !== "merged-not-moved" || !merged.has(item.id)), ...unlinked];
    if (rest.includes("--no-status")) for (const gap of drift) out(gap.line);
    for (const text of require("./look-back").lines(store, { list, facts: data.facts, cwd, env })) out(text); // #1187
    out(found.length ? found.map((item) => `- [${item.kind}] ${item.text}${item.kind === "issue-without-story" ? "; " : "\n    → "}${item.fix}`).join("\n") : ghRead
      ? "Nothing left out: every story's state matches git, gh and the facts."
      : "Nothing left out in the readable local state; the GitHub check is incomplete.");
    const kindOf = (id) => list.items.find((item) => item.id === id)?.kind || null;
    const away = awayPlan({ stories: list.items, line: list.line, config: store.config, ctx: { store, facts: data.facts, clone: store.clone(), kindOf, now: store.now() } });
    if (away.line) out(away.line);
    const starts = require("./next-start").lines(list, store);
    for (const text of starts) out(text);
    for (const text of require("./points").jobs(store)) out(text); // #689: the day's check of old points
    // the line reached: the sweep (own-cleanup value 4); not at the session start (--no-status)
    if (!rest.includes("--no-status") && starts.some((text) => text.startsWith("Line reached"))) {
      // only the main conversation with the user there removes anything (#1191)
      if (!caller() && require("../lib/workflow-mode").currentMode(cwd, store.config) !== "Away") require("./cleanup").atLineReached(store.root, out);
      // the test audit offer (#1300, value 4): not in a night run either
      if (!caller() && !require("./next-start").unattendedOf(store)) {
        const text = require("../lanes/test-offer").offer(store, list.items);
        if (text) out(text);
      }
    }
    for (const item of list.items.filter((one) => one.stage !== "done" && require("./spec-parts").heldBig(one))) out(`#${item.id} left out: too big for a night`);
    // a free builder slot with a ready story (#376); the running builders from the agents-status hook's list
    let running = 0;
    try { running = JSON.parse(require("node:fs").readFileSync(path.join(store.dir, "agents-active.json"), "utf8")).filter((one) => String(one?.role).replace(/^[\w.-]+:/, "") === "builder").length; } catch { running = 0; /* no agents file: none running */ }
    const mode = require("../lib/workflow-mode").currentMode(cwd, store.config);
    const asked = mode === "Away" ? [] : require("./waits").due(list, { now: store.now(), waitDays: require("./waits").waitDaysOf(store) }); // #931: Away asks nothing
    if (asked.length) out([require("./needs-you").needsYou({ config: store.config, waits: asked.length }).line, "Waits to ask:", ...asked.slice(0, 5).map((one) => `  ${one.line}`), ...(asked.length > 5 ? [`  +${asked.length - 5} more`] : [])].join("\n"));
    for (const text of require("./planner").idleLines(list, { facts: data.facts, clone: store.clone(), mode, running, builders: profile.builders, hasCard: store.hasCard, store, config: store.config })) out(text);
    // queued agent-trap lines wait for the day's docs PR (switch part D, value 2)
    try { const waiting = require("../lib/traps").queued(store.dir); if (waiting) out(`Traps: ${waiting} waiting (trickster traps flush; --batch when the line is reached)`); } catch { /* no queue: no line */ }
    // the story check at session start: saved as the merge gate's snapshot, its breaks shown, never a block (#313)
    const pulled = { prs: data.prsRead ? data.prs : null, skipped: data.prsRead ? null : GH_UNREADABLE };
    for (const text of require("./check-invariants").sessionLines(store, pulled)) out(text);
    // the one view (#698), then what changed since the last hand-off; the session start prints the view itself (--no-status)
    if (!rest.includes("--no-status")) out(`\nState, not instructions:\n${status.text}\n`);
    const changed = session?.at ? require("./changes").storeLines(store, session.at) : [];
    if (changed.length) out(`What changed since the last hand-off:\n${changed.join("\n")}\n`);
    return 0;
  } finally { release(); }
}

module.exports = { leftOut, processWarnings, batchLine, gather, awayLines, main };
