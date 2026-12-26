#!/usr/bin/env node
// Hook SessionStart: the session's context. Someone who is not the project's owner (`project.owner`; any identity
// counts: git user.name, the gh login) gets 5 short lines on how we work, and on their first session here the tour
// offer. Everyone gets the workflow contract, the orchestrate check and the playbook to read (the team's; the owner's
// only on the owner's clone: spec "Who can do what")
// and the overrides in force (Spec values, "Overrides"): the project's file is used, never the core one; a refused
// override is named. Never blocks. Tests: test/story/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { playbookStatus, fullPlaybooks, missingLine } = require("../lib/playbooks");

const LINES = [
  "Welcome. How we work here: tell me the idea in your own words (no brief needed).",
  "I ask the spec questions first (a few short rounds, three rough looks for a new screen), then write the Test plan.",
  "Tests come first, then the code, then the local check; the PR is opened from here.",
  "A PR merges only when its local check is green (and, for a screen, after your Look OK).",
  "Ask me to sync to refresh my rules from the base branch, or ask where things live.",
];
const TOUR_OFFER = 'Then offer, once: "New here? Type tour for a 5-step tour of how we work."';
const lower = (name) => String(name).trim().toLowerCase();

/** { additionalContext, markSeen }: the lines for this session; markSeen: the name to record as seen (first session) */
function sessionContext({ names = [], owner = "", seen = [], workflow = "", orchestrate = "", playbook = {}, missing = [], full = [], overrides = { active: [], refused: [] }, source = "", goals = "" }) {
  const lines = [workflow, orchestrate].filter(Boolean);
  if (goals) lines.push(`The project's goals: ${goals}`);
  let markSeen = null;
  const isOwner = Boolean(lower(owner)) && names.some((name) => lower(name) === lower(owner));
  // after a compact the session already had its first reply: no first-run or non-owner lines
  if (lower(owner) && !isOwner && source !== "compact") {
    lines.push("Start your first reply with these 5 lines, as written:", ...LINES.map((line) => `- ${line}`));
    if (!names.some((name) => seen.map(lower).includes(lower(name)))) { lines.push(TOUR_OFFER); markSeen = names[0] || null; }
  }
  if (playbook.team) lines.push(`Read the team playbook before the first job: ${playbook.team} (this project's own rules and corrections).`);
  if (isOwner && playbook.owner) lines.push(`On this clone (the owner's) also read ${playbook.owner}.`);
  for (const { kind, file, refused } of missing) if (kind === "team" || isOwner) lines.push(refused || missingLine(file));
  for (const { kind, text } of full) if (kind === "team" || isOwner) lines.push(text);
  for (const one of overrides.active) lines.push(`Override: ${one.kind} ${one.name}: use ${one.relative || one.file}, not trickster's.`);
  for (const one of overrides.refused) lines.push(`Override ${one.replaces} refused: ${one.why}.`);
  return { additionalContext: lines.length ? lines.join("\n") : null, markSeen };
}

/** the story orchestrate probe's timeout: 4 s scaled by the load factor, at most 11 s (the hook's limit is 15 s) */
const orchestrateTimeout = (env = process.env) => Math.min(require("../lib/load-factor").scaled(4000, env), 11000);

const PROBE_MS = 4000;
const VIEW_SPEC_MS = 1000;
const STEPS_MS = 4000; // one budget for the whole step part: the hook has 15 s (#1256, the first review's point 1)
const SETUP_BUDGET_MS = 1000; // the setup check's wait (docs/specs/switch-part-c.md, Spec values 2)
/** The view of `story status`, built here from file reads so a probe that times out never loses it (#698 value 21) */
function statusLines(root, config) {
  try {
    const status = require("../story/cli-status");
    const store = require("../story/store").openStore(root, { config });
    return `State, not instructions:\n${status.build(store, { specBudget: VIEW_SPEC_MS, deadline: Date.now() + status.HOOK_MS, max: 4000 }).text}`;
  } catch { return "Story status not read (trickster story status)."; }
}

// shortcut: a clone where no story has moved costs no git at session start; a spec committed for a story still in To do with
// no branch and no fact shows in `trickster next` only
const moved = (store) => {
  const { items, facts = [] } = store.read(), open = items.filter((item) => item.stage !== "done");
  return open.some((item) => item.stage !== "todo" || item.link?.branch || require("../story/cards").readCard(store.dir, item.id)) || facts.some((fact) => fact.story && fact.kind !== "added" && !fact.kind.startsWith("agent-"));
};

const block = (lines) => (lines.length ? ["Next steps (state, not instructions):", ...lines].join("\n") : "");

/** #1256 values 1, 5, 9: asks the ships due, then the calls of this session, what is overdue and the gone agents */
function stepLines(root, config, session) {
  try {
    const opened = require("../story/store").openStore(root, { config });
    let list;
    const store = { ...opened, read: () => (list ||= opened.read()) }; // read once; what a ship ask writes is not needed again here
    const quiet = () => require("../lib/workflow-mode").profileOf(root, config).quietMinutes;
    const { goneLines } = require("../story/agent-pulse"); // the profile (a git call) is read only with a stopped agent listed
    const gone = () => (goneLines(store.dir, store.now(), 1).length ? goneLines(store.dir, store.now(), quiet()) : []);
    if (!moved(store)) return block(gone());
    const cheap = { deadline: Date.now() + require("../lib/load-factor").scaled(STEPS_MS), left: new Set() };
    const shipped = require("../ship/auto-next").askShips(root, store, null, cheap);
    const Plan = require("../story/steps-plan"), budget = { ...cheap, all: Plan.stepsOf(store, { budgetMs: VIEW_SPEC_MS }) };
    const late = Plan.overdueLines(store, budget), calls = Plan.callLines(store, session, budget);
    const rest = cheap.left.size ? [`${cheap.left.size} stories not fully checked at session start: trickster next`] : [];
    return block([...shipped, ...calls, ...(late.length ? ["Overdue:", ...late] : []), ...rest, ...gone()]);
  } catch { return "Next steps not read (trickster next)."; }
}

/** The probe's lines without the drift the view already holds; the probe names a story title first, the view by number */
function unseen(orchestrate, view, items) {
  const { renamed } = require("../story/short");
  const shown = new Set(view.split("\n").map((line) => line.replace(/^- /, "")).flatMap((line) => [line, renamed(line, items)]));
  return orchestrate.split("\n").filter((line) => !/#\d/.test(line) || !shown.has(line)).join("\n");
}

/** The welcome's worst case (the hook's limit is 15 s): the probes, orchestrate, the view and the setup check run side by side,
 * so the slowest of them, plus the setup budget again as margin for the setup lock and its runner's start */
const worstCaseMs = (env = process.env) => Math.max(PROBE_MS, orchestrateTimeout(env), SETUP_BUDGET_MS) + SETUP_BUDGET_MS;

const run = (command, args, cwd, timeout = PROBE_MS) => new Promise((resolve) => {
  execFile(command, args, { cwd, encoding: "utf8", timeout, windowsHide: true }, (error, stdout) => resolve(error ? "" : String(stdout).trim())); // a failed probe contributes no context
});

const hhmm = (at) => at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
/** While Away is on: since when, from the parsed awayStarted, never its raw text (docs/specs/one-away-mode.md, value 6);
 * while Away's time-up marker is set: the summary waited for the owner (switch part D, value 3) */
function endedLine(root, config) {
  try {
    const mode = require("../lib/workflow-mode");
    if (mode.currentMode(root, config) === "Away") {
      const since = new Date(Date.parse(mode.gitConfig(root, "trickster.awayStarted")));
      return `Away is on${Number.isFinite(since.getTime()) ? ` since ${hhmm(since)}` : ""}: say back to end it`;
    }
    const at = mode.awayEndedAt(root);
    return at ? `Away ended at ${hhmm(at)}: nothing new started after that; the summary waited for you: ${mode.statusCommand(mode.gitConfig(root, "trickster.awayEndedFrom"))}.` : "";
  } catch { return ""; }
}

async function main(raw) {
  let input = {};
  try { input = JSON.parse((raw ?? fs.readFileSync(0, "utf8")) || "{}"); } catch { /* no input: the project folder below */ }
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const config = require("../lib/config").loadConfig(root);
  if (!config) return;
  try {
    const { pruneCauses, causeTrust } = require("../lib/causes");
    pruneCauses(causeTrust(root), { retentionDays: config.state.retentionDays });
  } catch { process.stderr.write("cause: could not prune cause records\n"); }
  const dir = require("../lib/main-checkout").stateDir(root, { config });
  const mode = require("../lib/workflow-mode").currentMode(root, config);
  const setup = require("./setup-check").startSetupCheck({ root, state: dir, mode, budgetMs: SETUP_BUDGET_MS }).catch(() => ({}));
  // the probes and the setup check run side by side: the worst case is the slowest one, not their sum
  const probes = Promise.all([run("git", ["config", "user.name"], root), run("gh", ["api", "user", "-q", ".login"], root),
    run(process.execPath, [path.join(__dirname, "..", "..", "bin", "trickster.js"), "story", "orchestrate", "--no-status"], root, orchestrateTimeout()), setup]);
  // shortcut: built while the children run; a view slower than a probe's 4 s timeout loses that probe's answer
  try { require("../story/round-cap").closeNoVerdicts(require("../story/store").openStore(root, { config })); } catch (error) { process.stderr.write(`trickster: old No verdict questions not closed: ${require("../checks/secrets").errorLine(error)}\n`); }
  const view = statusLines(root, config);
  const steps = stepLines(root, config, String(input.session_id || ""));
  const [user, login, orchestrate, checked] = await probes;
  let items;
  try { items = require("../story/store").openStore(root, { config }).read().items; } catch { items = []; /* unreadable: compared by number */ }
  const probe = unseen(orchestrate, view, items); // drift already in the view prints once
  const names = [user, login].filter(Boolean);
  const seenFile = path.join(dir, "seen-users.json");
  const { readJson, writeJson } = require("../lib/artifacts");
  const seen = readJson(seenFile, [], { warn: () => {} });
  const overrides = require("../lib/overrides").loadOverrides(root, config);
  let workflow = "";
  try { workflow = fs.readFileSync(require("../lib/overrides").resolve(root, config, "rule", "workflow"), "utf8").replace(/\r\n/g, "\n"); } catch { /* keep the rest of the welcome when the contract cannot be read */ }
  const missing = playbookStatus(root, config);
  const existing = Object.fromEntries(Object.entries(config.playbook).filter(([kind]) => !missing.some((one) => one.kind === kind)));
  // #1298: no clean-up offer after a compact or when nobody is there to say yes
  const full = input.source === "compact" || mode === "Away" || require("../lib/switches").nightOn(root) ? [] : fullPlaybooks(root, config);
  let answers = ""; // #1273 value 12: lines no running session will print; taken last, so a hook killed while it waited loses none
  try { answers = require("../story/watch-results").unheard(dir, String(input.session_id || ""), Date.now()).join("\n"); } catch (error) { process.stderr.write(`trickster: queued lines not read: ${require("../checks/secrets").errorLine(error)}\n`); }
  const { additionalContext, markSeen } = sessionContext({ names, owner: config.project.owner, seen: Array.isArray(seen) ? seen : [], workflow, orchestrate: [answers, probe, view, steps, endedLine(root, config)].filter(Boolean).join("\n"), playbook: existing, missing, full, overrides, source: input.source, goals: config.project.goals });
  if (markSeen) writeJson(seenFile, [...(Array.isArray(seen) ? seen : []), markSeen]);
  const systemMessage = checked.lines?.length ? checked.lines.join("\n") : null; // the user sees it; never Claude's context
  if (additionalContext || systemMessage) process.stdout.write(JSON.stringify({ ...(additionalContext ? { hookSpecificOutput: { hookEventName: "SessionStart", additionalContext } } : {}), ...(systemMessage ? { systemMessage } : {}) }));
}

if (require.main === module) main().catch(() => { /* a session start is never blocked by the welcome */ }).finally(() => { process.exitCode = 0; });
module.exports = { main, sessionContext, unseen, orchestrateTimeout, worstCaseMs };
