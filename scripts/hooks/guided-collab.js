#!/usr/bin/env node
// Hook UserPromptSubmit: a brief or a feature/fix request goes to feature-build and orchestrate (spec, tests first,
// story, job card, agents); an idea or wish gets its question-rounds line (#1104);
// a prompt that is just "sync" runs skill sync, just "tour" gives the 5-step tour. Questions,
// reviews and read-only asks get nothing. Never blocks: always exit 0, the context goes out as JSON. With
// TRICKSTER_RELOAD=<version> and TRICKSTER_LOADED (hooks/pinned.js), it compares the saved copies and adds a needed reload
// line once per session id and loaded/pin pair (marker <state>/reload-seen.json); with TRICKSTER_BEHIND=<version> (the
// plugin is newer: an update stopped halfway) that line instead. It records the payload's
// transcript_path for `story learn`, and adds the context warning once the context
// reaches handoff.warnPercent of the window (context-size.js).
// An agent's report that arrives as a message of its own (a frame or another sender, not-the-user.js) gets one news line (#339).
// Tests: test/unit/short-messages-hooks.test.js, test/story/phase4-tests-first.test.js, test/lib/watch-and-learn-lib.test.js, test/story/session-checkpoint-warn.test.js.
const fs = require("node:fs");

const BRIEF_WORDS = /\bMission\b|Your mission|you are working on|implement the module/i;
const BUILD_REQUEST = /\b(build|create|make|implement|develop|add)\b[^.\n]{0,25}\b(module|feature)\b/i;
const CHANGE_REQUEST = /(?:^|[.!?:\n])\s*(?:please\s+)?(?:(?:can|could|would) you\s+(?:please\s+)?|do\s+)?(?:add|build|create|implement|make|fix|change)\b|\b(?:want|need|would like)\s+(?:(?:a|an|the|new|bug)\s+)*(?:feature|fix)\b/i;
// Read/Do/Show/Find can introduce a brief or a build. Questions and explanations still take precedence.
const INFORMATION_REQUEST = /^\s*(?:please\s+)?(?:(?:can|could|would)(?!\s+you\s+(?:please\s+)?(?:add|build|create|implement|develop|make|fix|change)\b)|how|what|why|when|where|who|which|should|does|did|is|are|do\s+(?:i|you|we|they)|explain|list|search|describe|summari[sz]e|tell|continue)\b/i;
const DECLINED_REQUEST = /^\s*i\s+(?:do not|don['’]t)\s+(?:want|need)\b/i;
// Review intent wins over a pasted brief's headings, steps and build words
const REVIEW_REQUEST = /^\s*(?:#{1,6}\s+)?(?:(?:please|can you|could you|i (?:want|need) you to)\s+)?(?:(?:do|run|perform|conduct)\s+(?:an?\s+)?)?(?:review|audit|inspect)\b|^\s*#{1,6}\s+[^\n]*\b(?:review|audit)\s*(?:\n|$)/i;
const READ_ONLY_REQUEST = /(?:^|[.!?\n])\s*(?:#{1,6}\s+)?(?:this is (?:a )?)?read[- ]only\b|\bread[- ]only\s+(?:review|audit|inspection|investigation|analysis)\b|\b(?:do not|don['’]t)\s+(?:change|edit|modify)\s+(?:anything|(?:any\s+)?files?|(?:the\s+)?code)\b/i;
const MIN_BRIEF = 1200;
const MIN_WORDS_BRIEF = 300;

const QA_CONTEXT = [
  "GUIDED COLLABORATION: this prompt is a brief or a request for a feature or fix.",
  "Never code from the brief and never commit it as a doc.",
  "Run skill feature-build first: read the code, then the spec Q&A: deep question rounds until nothing is open (question tool; three rough looks for a new screen),",
  "ending in a spec with a Test plan and a Status. The brief's points are answers to those questions, not the spec.",
  "Tests first, then the code, then the PR (trickster rule rule:collaborating).",
  "Use skill orchestrate for the story on the story list, the job card and the agents.",
  "The main conversation hands out work and reviews; it doesn't build.",
].join(" ");
// An idea or a wish is discussed first (#1104): a line that opens like one, or a long message that is no plain command
const IDEA = /(?:^|[.!?])[ \t]*(?:new idea\b|idea[ \t]*:|i have an idea\b|what if\b|i wish\b|it would be nice\b|we should (?!be\b|not be\b)\w+)/im;
// #1435: "The helper should also review", "one more idea", never "it should work" or a question
const WISH = /(?:^|[.!?\n])[ \t]*(?:(?:and|also|but|so|ok|then)[ \t,]+)*(?!(?:this|that|it|i|we|you|what|which|where|when|why|how)\b)(?:[\w'-]+[ \t]+){1,4}should[ \t]+(?!i\b|we\b|be\b|not be\b)\w+(?![^.!\n]*\?)|\b(?:i have an?|one more|another|a better)\b(?:(?!\bthe\b)[^.\n]){0,20}\bidea\b/i;
const PLAIN_COMMAND = /^\s*(?:please\s+)?(?:fix|build|file|continue|ship|merge|run)\b/i;
const LONG_MESSAGE = 600;
const IDEA_CONTEXT = "An idea or wish (an order for a feature or fix goes through skill feature-build, spec first; a bug, an answer or a plain question: ignore this line): record it at once, read the code, then ask its question rounds (question tool), ending with spec now or save; never only a yes or no. Nothing is agreed, specced or built before the answer.";
// Whole phrases only (single words like gn or afk never count); a question about Away or its mode is no goodbye
const LEAVING = /\b(?:i['’]?m afk|i am afk|going afk|going gaming|going to bed|good night|call it a day|done for today|see you tomorrow|how long should i wait)\b/i;
const LEAVING_CONTEXT = [
  "The user is leaving: offer the attended block now (skill orchestrate, modes.md).",
  "Run trickster story orchestrate, say what needs them and what would run without them, then ask with the question tool: Do the block now / later / skip.",
  "After the block (merges, morning steps and looks, triage, specs), ask: Night run until <clock> / Away for 1 h / 3 h / 5 h, with the plan; a night has its question round first (modes.md, \"Night run\"), and starts with the owner's typed \"night run until HH:MM\", plus \"auto merge on\" if it should merge.",
].join(" ");
const ONLY_DELTA = "Tell them only what changed while away, as one short list (below); never mention the backlog.";
// #1210: what a night or Away left open is asked, not listed
const QUESTION_ROUND = "Then run skill `questions`, unasked, then what comes next (nothing open: only what comes next).";
const BACK_CONTEXT = `Away ended: the user is back (only a whole-message "back", "stop away" or "normal mode" ends it). ${ONLY_DELTA}`;
const DAY = 24 * 3600e3;
const SYNC_CONTEXT = "The user typed the keyword sync: run skill sync now, nothing else.";
const TOUR_CONTEXT = [
  "The user typed the keyword tour: give the 5-step tour now, one short paragraph per step, then ask if they want to try step 2:",
  "1. The / menu holds the few commands they type; everything else they ask for in their own words. 2. A story: tell Claude an idea in a few words; it lands on the story list.",
  "3. Its spec: deep question rounds, your yes to the written spec, then the failing tests. 4. How it ships: tests first, the code, the local check, a PR.",
  "5. The look (a project with a UI): screens come back as pictures; they say Look OK or what's off. More: they ask what they can do here.",
].join(" ");

// An owner's correction (#395 Spec values): whole English words only; the orchestrator logs it in the same turn
const CORRECTION = /^\s*(?:no|nope|wrong|stop)\b|\b(?:that['’]s wrong|that is wrong|not what i asked|i said|i told you|you should have|why did you|don['’]t do that|you forgot|that['’]s not right)\b/i;
const CORRECTION_CONTEXT = 'Owner correction? In this turn put the line in its home (rule playbook-homes) and tell them: "Playbook: <file> now says …"';
// The user did not follow, or was not followed (#1179): whole phrases, ' or ’ or none; it takes the correction line's place
const NOT_UNDERSTOOD = /\b(?:wdym|wym|what do you mean|what does that mean|not what i (?:mean|meant|wanted)|did you understand|you misunderstood|i don['’]?t get it|i (?:don|didn)['’]?t understand(?!\s+(?:why|how)\b))\b/i;
const NOT_UNDERSTOOD_CONTEXT = 'Not understood? Only if it is about your last message: say it another way with one example of the result; two readings: show both, ask which. Start nothing new before the answer. Log it: trickster story retro log <id> --signal correction --subject understanding --cause "<what was misread>" --evidence "<their words>"';

/** The line for a user's own prompt that says something was wrong: not understood wins over a correction; null: neither */
function missLine(prompt) {
  if (NOT_UNDERSTOOD.test(prompt)) return NOT_UNDERSTOOD_CONTEXT;
  return CORRECTION.test(prompt) ? CORRECTION_CONTEXT : null;
}

function looksLikeBrief(text) {
  const headings = (text.match(/^#{1,3}\s+\S/gm) || []).length;
  const steps = (text.match(/^\s*\d+[.)]\s+\S/gm) || []).length;
  if (BRIEF_WORDS.test(text) && text.length >= MIN_WORDS_BRIEF) return true;
  return text.length >= MIN_BRIEF && headings >= 1 && steps >= 3;
}

const { notTheOwner } = require("../lib/not-the-user");

/** The session's transcript path, keyed by the payload's cwd (<state>/transcript-path.json), for `story learn` (#329) */
function recordTranscript(payload) {
  if (!payload?.transcript_path || !payload?.cwd) return;
  try {
    const file = require("node:path").join(require("../lib/main-checkout").stateDir(process.env.CLAUDE_PROJECT_DIR || process.cwd()), "transcript-path.json");
    let map = {};
    try { map = JSON.parse(fs.readFileSync(file, "utf8")); } catch { map = {}; } // best-effort transcript hint: learn can scan the session folders
    map[payload.cwd] = { session: String(payload.session_id || ""), path: payload.transcript_path, at: new Date().toISOString() };
    // the 50 newest cwds: worktrees come and go
    require("../lib/artifacts").writeJson(file, Object.fromEntries(Object.entries(map).sort((a, b) => String(b[1]?.at).localeCompare(String(a[1]?.at))).slice(0, 50)));
  } catch { return; /* no state folder: learn falls back to the folders */ }
}

/** The context to add for a prompt, or null */
function promptContext(prompt) {
  const text = String(prompt || "").replace(/\r\n/g, "\n");
  if (/^\s*sync\s*$/i.test(text)) return SYNC_CONTEXT;
  if (/^\s*tour\s*$/i.test(text)) return TOUR_CONTEXT;
  const skipped = REVIEW_REQUEST.test(text) || READ_ONLY_REQUEST.test(text) || DECLINED_REQUEST.test(text);
  const change = BUILD_REQUEST.test(text) || CHANGE_REQUEST.test(text);
  const idea = !skipped && (IDEA.test(text) || (WISH.test(text) && !PLAIN_COMMAND.test(text) && !change) || (text.length > LONG_MESSAGE && !PLAIN_COMMAND.test(text)));
  if (LEAVING.test(text) && !(/\b(?:away|mode)\b/i.test(text) && (text.includes("?") || INFORMATION_REQUEST.test(text)))) return idea ? `${LEAVING_CONTEXT}\n${IDEA_CONTEXT}` : LEAVING_CONTEXT;
  if (skipped) return null;
  const request = looksLikeBrief(text) || change;
  if (idea) return IDEA_CONTEXT;
  if (INFORMATION_REQUEST.test(text)) return null;
  return request ? QA_CONTEXT : null;
}

/** The user is typing: the "Away's time ran out" marker goes, and the line says the summary waited (value 3) */
function endedLine(settingsFor) {
  try {
    const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
    const mode = require("../lib/workflow-mode");
    const settings = settingsFor(root);
    // read the mode first: an Away whose time ran out unnoticed is recorded now, so this prompt clears it
    try { const config = require("../lib/config").loadConfig(root); if (config) mode.currentMode(root, config, Date.now(), settings); } catch { /* an unreadable mode: the marker as it is */ }
    const at = mode.awayEndedAt(root, Date.now(), {}, settings);
    const from = at && settings.read("trickster.awayEndedFrom"); // read before the marker goes
    mode.clearEnded(root, settings);
    return at ? `Away ended at ${at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}: the summary waited for you. Run ${mode.statusCommand(from)} and show it. ${ONLY_DELTA} ${QUESTION_ROUND}\n${delta(root, from || at - DAY)}` : null;
  } catch { return null; }
}

/** What changed since Away started (#692); from: the stored start, or a time when none was stored */
function delta(root, from) {
  try {
    const store = require("../story/store").openStore(root);
    return require("../story/orchestrate").awayLines(store, new Date(from).toISOString(), { cwd: root }).join("\n");
  } catch { return "What changed while away could not be read (trickster changes --since 24h)."; }
}

/** An agent's report that arrives as a message of its own gets one line, with the profile's number (#339, rule chat-messages); null: messageLines 0 or an unreadable config */
function newsLine() {
  try {
    const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
    const config = require("../lib/config").loadConfig(root);
    const lines = config && require("../lib/workflow-mode").profileOf(root, config).messageLines;
    return Number.isInteger(lines) && lines > 0 ? `News for the user? One table or sentence, at most ${lines} lines; a failure, a warning or a question in full. No news: reply with only ".", never repeat an earlier line or a question still open.` : null;
  } catch { return null; } // never blocks the prompt, never prints the message it read
}

/** The reload line (#337), or the unfinished update's, once per session id and loaded/pin pair; null otherwise. */
function pluginLine(sessionId) {
  const { TRICKSTER_RELOAD: version, TRICKSTER_LOADED: loaded, TRICKSTER_BEHIND: behind } = process.env;
  if (!version && !behind) return null;
  let state;
  try { state = require("../lib/main-checkout").stateDir(process.env.CLAUDE_PROJECT_DIR || process.cwd()); } catch { /* unreadable state: unknown */ }
  const reload = version ? require("../lib/reload-needed").reloadNeeded(state, loaded, version) : null;
  if (reload && !reload.needed) return null;
  const told = version ? `${loaded || "unknown"}:${version}` : `behind ${behind}`;
  try {
    const file = require("node:path").join(state, "reload-seen.json");
    const session = String(sessionId || "none");
    let seen = {};
    try { seen = JSON.parse(fs.readFileSync(file, "utf8")); } catch { seen = {}; } // best-effort marker: a lost one only repeats the reload hint
    if (seen[session] === told) return null;
    fs.writeFileSync(file, JSON.stringify({ [session]: told }));
  } catch { /* no state folder: say it anyway */ }
  if (!version) return `trickster: the update to ${behind} did not finish; the hooks run ${require("../../package.json").version}. Type /trickster:update`;
  return `trickster ${version} is installed: type /reload-plugins (${reload.area} changed)`;
}

/** An explicit "back", "stop away" or "normal mode" ends Away; anything else keeps it (mode back to modes.default, awayUntil unset); the return's context when it was Away, else null */
function endAway(prompt, settingsFor) {
  try {
    const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
    const config = require("../lib/config").loadConfig(root);
    const mode = require("../lib/workflow-mode");
    const settings = config && settingsFor(root);
    if (!config || mode.currentMode(root, config, Date.now(), settings) !== "Away") return null;
    // only an explicit "back", "stop away" or "normal mode" ends Away (switch part D, value 5; #415)
    if (require("../lib/away-back").stillAway(prompt)) return null;
    const from = settings.read("trickster.awayStarted"); // read before the keys go
    mode.endAway(root, settings);
    return `${BACK_CONTEXT} Run ${mode.statusCommand(from)} and show it. ${QUESTION_ROUND}\n${delta(root, from || Date.now() - DAY)}`;
  } catch { return null; } // never blocks the prompt
}

/** A night run ran out: the question round, with the owner's first message after it, once a night (#1210; marker <state>/night-over.json) */
function nightOver() {
  try {
    const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
    const { get, nightOn } = require("../lib/switches");
    const { entry } = get(root, "nightRun");
    if (!entry || entry.value === "off" || nightOn(root) || Date.now() - Date.parse(entry.at) > 7 * DAY) return null;
    const file = require("node:path").join(require("../lib/main-checkout").stateDir(root), "night-over.json");
    let told = null;
    try { told = JSON.parse(fs.readFileSync(file, "utf8")).night; } catch { told = null; } // best-effort marker: a lost one only repeats the round
    if (told === entry.at) return null;
    require("../lib/artifacts").writeJson(file, { night: entry.at });
    return `The night run ended at ${entry.value}: do what this conversation has not done yet, repeat nothing: show its recap (skill recap). ${QUESTION_ROUND}`;
  } catch { return null; } // never blocks the prompt
}

/** #1318: the preparation, after the owner's accepted night phrase (the switch hook ran first), else null */
function nightStart(payload) {
  try {
    if (payload.agent_id) return null;
    const [name, value, cap] = require("./switch-chat").wordsOf(payload.prompt) || [];
    const Switches = require("../lib/switches");
    if (name?.toLowerCase() !== "nightrun" || value === "off") return null;
    if (cap !== undefined) require("./switch-chat").usageCapOf(cap);
    return Switches.nightOn(process.env.CLAUDE_PROJECT_DIR || process.cwd()) ? require("../story/ready-list").PREPARATION : null;
  } catch { return null; /* never blocks the prompt: the line is only advice */ }
}

/** The steps of the moment the user's words open (#1517, "wrap up"), else null */
function momentPart(payload) {
  try {
    const lines = require("../story/workflow-lines");
    const moment = !payload.agent_id && lines.momentOf(payload.prompt);
    return moment ? lines.momentLines(process.env.CLAUDE_PROJECT_DIR || process.cwd(), moment)?.join("\n") || null : null;
  } catch { return null; } // never blocks the prompt: the skill's top line has the list printed
}

function main(raw) {
  let payload;
  try { payload = JSON.parse((raw ?? fs.readFileSync(0, "utf8")) || "{}"); } catch { return 0; } // unreadable input: never block the prompt
  recordTranscript(payload);
  // a missing or non-string prompt is no owner's prompt: it keeps Away and awayEndedAt (value 5)
  const user = typeof payload?.prompt === "string" && !notTheOwner(payload);
  let read;
  const settingsFor = (root) => (read ||= require("../lib/workflow-mode").settingsOf(root)); // one settings read a prompt
  const report = typeof payload?.prompt === "string" && !user; // the frame of an agent's report (the text itself is never read further)
  const additionalContext = [pluginLine(payload?.session_id), report ? newsLine() : null, user ? endedLine(settingsFor) : null, user ? endAway(payload?.prompt, settingsFor) : null, user ? nightOver() : null, user ? nightStart(payload) : null, user ? momentPart(payload) : null, user ? promptContext(payload?.prompt) : null, user ? missLine(payload.prompt) : null, user ? require("./context-size").warningLine(payload, process.env.CLAUDE_PROJECT_DIR || payload?.cwd || process.cwd()) : null].filter(Boolean).join("\n") || null;
  const systemMessage = setupLines(payload);
  if (additionalContext || systemMessage) process.stdout.write(JSON.stringify({ ...(additionalContext ? { hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext } } : {}), ...(systemMessage ? { systemMessage } : {}) }));
  return 0;
}

/** The setup check's lines a slow check left for this checkout (docs/specs/switch-part-c.md), once, for the user only */
function setupLines(payload) {
  try {
    const root = process.env.CLAUDE_PROJECT_DIR || payload?.cwd || process.cwd();
    return require("./setup-check").takeSetupLines(require("../lib/main-checkout").stateDir(root), root)?.join("\n") || null;
  } catch { return null; } // never blocks the prompt
}

if (require.main === module) process.exitCode = main();
module.exports = { main, promptContext };
