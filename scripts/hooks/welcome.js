#!/usr/bin/env node
// Hook SessionStart: the session's context. Someone who is not the project's owner (`project.owner`; any identity
// counts: git user.name, the gh login) gets 5 short lines on how we work, and on their first session here the tour
// offer. Everyone gets the workflow contract, the orchestrate check and the playbook to read (the team's; the owner's
// only on the owner's clone: spec "Who can do what")
// and the overrides in force (Spec values, "Overrides"): the project's file is used, never the core one; a refused
// override is named. Never blocks. Tests: test/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const LINES = [
  "Welcome. How we work here: tell me the idea in your own words (no brief needed).",
  "I ask the spec questions first (a few short rounds, one drawing for screens), then write the Test plan.",
  "Tests come first, then the code, then the local check; the PR is opened from here.",
  "A PR merges only when its local check is green (and, for a screen, after your Look OK).",
  "Type sync to refresh my rules from the base branch; /where says where everything lives.",
];
const TOUR_OFFER = 'Then offer, once: "New here? Type tour for a 5-step tour of how we work."';
const lower = (name) => String(name).trim().toLowerCase();

/** { additionalContext, markSeen }: the lines for this session; markSeen: the name to record as seen (first session) */
function sessionContext({ names = [], owner = "", seen = [], workflow = "", orchestrate = "", playbook = {}, overrides = { active: [], refused: [] }, source = "" }) {
  const lines = [workflow, orchestrate].filter(Boolean);
  let markSeen = null;
  const isOwner = Boolean(lower(owner)) && names.some((name) => lower(name) === lower(owner));
  // after a compact the session already had its first reply: no first-run or non-owner lines (docs/specs/session-checkpoint.md)
  if (lower(owner) && !isOwner && source !== "compact") {
    lines.push("Start your first reply with these 5 lines, as written:", ...LINES.map((line) => `- ${line}`));
    if (!names.some((name) => seen.map(lower).includes(lower(name)))) { lines.push(TOUR_OFFER); markSeen = names[0] || null; }
  }
  if (playbook.team) lines.push(`Read the team playbook before the first job: ${playbook.team} (this project's own rules and corrections).`);
  if (isOwner && playbook.owner) lines.push(`On this clone (the owner's) also read ${playbook.owner}.`);
  for (const one of overrides.active) lines.push(`Override: ${one.kind} ${one.name}: use ${one.relative || one.file}, not trickster's.`);
  for (const one of overrides.refused) lines.push(`Override ${one.replaces} refused: ${one.why}.`);
  return { additionalContext: lines.length ? lines.join("\n") : null, markSeen };
}

/** Only the playbook files this checkout has (a fresh install has none yet) */
const existing = (root, playbook = {}) => Object.fromEntries(Object.entries(playbook).filter(([, file]) => file && fs.existsSync(path.join(root, file))));

/** the story orchestrate probe's timeout: 4 s scaled by the load factor, at most 11 s (the hook's limit is 15 s) */
const orchestrateTimeout = (env = process.env) => Math.min(require("../lib/load-factor").scaled(4000, env), 11000);

function run(command, args, cwd, timeout = 4000) {
  try { return execFileSync(command, args, { cwd, encoding: "utf8", timeout, stdio: ["ignore", "pipe", "ignore"], windowsHide: true }).trim(); } catch { return ""; } // a failed probe contributes no context
}

/** While Away's time-up marker is set: the summary waited for the owner (switch part D, value 3) */
function endedLine(root) {
  try {
    const at = require("../lib/workflow-mode").awayEndedAt(root);
    return at ? `Away ended at ${at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}: nothing new started after that; the summary waited for you (trickster story handoff).` : "";
  } catch { return ""; }
}

function main() {
  let input = {};
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { /* no input: the project folder below */ }
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const config = require("../lib/config").loadConfig(root);
  if (!config) return;
  const names = [run("git", ["config", "user.name"], root), run("gh", ["api", "user", "-q", ".login"], root)].filter(Boolean);
  const dir = require("../lib/main-checkout").stateDir(root, { config });
  const seenFile = path.join(dir, "seen-users.json");
  const { readJson, writeJson } = require("../lib/artifacts");
  const seen = readJson(seenFile, [], { warn: () => {} });
  const overrides = require("../lib/overrides").loadOverrides(root, config);
  let workflow = "";
  try { workflow = fs.readFileSync(require("../lib/overrides").resolve(root, config, "rule", "workflow"), "utf8"); } catch { /* keep the rest of the welcome when the contract cannot be read */ }
  // Two 4-second identity probes plus this 4-second check leave 3 seconds within the hook's 15-second limit.
  const orchestrate = run(process.execPath, [path.join(__dirname, "..", "..", "bin", "trickster.js"), "story", "orchestrate"], root, orchestrateTimeout());
  const { additionalContext, markSeen } = sessionContext({ names, owner: config.project.owner, seen: Array.isArray(seen) ? seen : [], workflow, orchestrate: [orchestrate, endedLine(root)].filter(Boolean).join("\n"), playbook: existing(root, config.playbook), overrides, source: input.source });
  if (markSeen) writeJson(seenFile, [...(Array.isArray(seen) ? seen : []), markSeen]);
  if (additionalContext) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext } }));
}

if (require.main === module) {
  try { main(); } catch { /* a session start is never blocked by the welcome */ }
  process.exitCode = 0;
}
module.exports = { sessionContext, orchestrateTimeout };
