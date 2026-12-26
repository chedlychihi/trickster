// The call log (#313 part 3): the fact-guard hook appends each Bash, PowerShell and Monitor call with its agent (null: the main conversation) to
// <state>/hook-calls.jsonl, { at, agent, agentId, cwd, cmd, verdict }, the last ~200 kept; cmd holds only story-write, traps flush and work
// text (#901), verdict the verdict command's text (#884). callerAgent: the latest line in WINDOW_MS whose cmd matches the call decides;
// no match: a main line of the same verb (its text cut or split, none of that verb by an agent, #1142) passes, else any agent line in the window refuses; none: nobody. Limits: an agent whose call reaches the CLI after the window passes; the
// file is no more guarded than the hook's text layer. `merge` is read by its own rule (mergeCaller, #934). Tests: test/story/story-facts-by-tool.test.js, test/merge/merge-caller.test.js.
const fs = require("node:fs");
const path = require("node:path");

const FILE = "hook-calls.jsonl";
const KEEP = 200;
const WINDOW_MS = 30000;
const CMD_MAX = 300;
const DECISION_MAX = 5000; // #1299: main's decision is compared whole
const UNKNOWN = "an unknown caller (no logged call has these words)";
const ANSWERED = "an unknown caller (the logged merge with these words already answered a run: type it again)";
/** the merge claims this process made: a run that asks more than once claims once */
const claimed = new Set();

// #1192: the one list of `story` verbs that ask who called: what is logged, where a call starts and what matches all read it.
// The number: how many words after the verb name its target, compared by position (the verbs with a form of their own below ignore it)
const VERBS = { add: 0, idea: 0, "main add": 0, log: 1, fact: 2, refact: 1, set: 1, undo: 1, restore: 1, reopen: 1, "spec-ready": 1, answer: 1,
  triage: 2, track: 1, move: 1, line: 1, low: 0, notes: 0, "batch (?:set|add|remove|order|done|clear)": 0, "card brief": 0, "sweep apply": 0,
  put: 3, end: 2, accept: 1, tick: 1, untick: 2, step: 2, hold: 1, resume: 1, "look-shown": 1, retro: 1, orchestrate: 0, points: 1, watch: 0 };
const VERB = `(?:story\\s+(?:${Object.keys(VERBS).join("|").replace(/ /g, "\\s+")})|traps\\s+flush|codex\\s+review)\\b`;
const CLI = "(?<=\\btrickster(?:\\.(?:exe|cmd|ps1|js))?\\s+)";
const STORY = new RegExp(`\\b${VERB}.*|${CLI}(?:work|set|unset|switch|profile|lanes\\s+--unapproved|audit\\s+--stories)\\b.*|${CLI}merge\\b(?:(?!\\s#)[^)}])*`, "gi");
const CALLS_MAX = 20;
/** Where a call starts: STORY without its tail */
const START = new RegExp(`\\b${VERB}|${CLI}(?:work|set|unset|switch|profile|lanes|merge|audit\\s+--stories)\\b`, "gi");

/** #1172 value 8: an agent's line, read with no parser, so nothing hides a call from it: at every place a call starts in the raw
 *  text (quotes, comments, $( ) and here-documents too), each way it could end. Too many only refuses more */
function everyCall(text) {
  const raw = String(text).replace(/[\\`]\r?\n/g, " "), found = new Set();
  for (const kept of [raw, raw.replace(/[0-9*&]?[<>]+(?:&[0-9-])?[ \t]*[^\s;&|()<>"']*/g, " ")]) { // with and without redirects
    for (const base of [kept, kept.replace(/["'`\\]/g, "")]) {
      for (const start of base.matchAll(START)) {
        const line = base.slice(start.index).split(/\r?\n/)[0];
        for (const end of [...[...line.matchAll(/[;&|(){}<>#"'`]/g)].slice(0, 40).map((stop) => stop.index), line.length]) {
          found.add(line.slice(0, end).replace("<>".includes(line[end]) ? /\s+[0-9*]?$/ : /\s+$/, "")); // `2>` is no word of the call
        }
      }
    }
  }
  return [...found];
}

/** The story writes (including triage and sweep apply) of a command as a list, one per call (call-split.js), or null */
function storyText(text, mark = null, tool) { // mark.cut: a part the hook itself cut at its cap (#1142: only the hook says so)
  if (!/story|trickster|traps|codex/i.test(String(text).replace(/["'`\\]/g, ""))) return null; // #661: most commands hold no call, so the splitter is not loaded
  const found = mark?.agent ? everyCall(text) : require("./call-split").splitCalls(text, tool).flatMap((call) => [...call.text.replace(/\r/g, " ").matchAll(STORY)].filter((one) => !call.quoted[one.index])).map((one) => one[0].trim());
  const decision = (part) => /^story\s+log\b.*\s--kind\s+decision(?:\s|$)/i.test(part); // the one `story log` kind an agent is refused (#1299)
  const parts = found.filter((part) => !/^story\s+log\b/i.test(part) || decision(part))
    .map((part) => {
      const max = !mark?.agent && decision(part) ? DECISION_MAX : CMD_MAX;
      if (mark && part.length > max) mark.cut = true;
      return part.slice(0, max);
    });
  return parts.length ? parts.slice(0, mark?.agent ? undefined : CALLS_MAX) : null; // no cap for an agent: padding would push the real call out
}
/** A logged line's calls (an older line holds one text joined with " ; ") */
const partsOf = (cmd) => (Array.isArray(cmd) ? cmd : typeof cmd === "string" ? cmd.split(" ; ") : []);

/** The `trickster verdict <word> ...` text of a shell call (quotes dropped, cut at a pipe, `&` or a line end; a `;` stays), or null */
function verdictText(text) {
  const found = /\btrickster(?:\.(?:exe|cmd|ps1|js))?\s+verdict\s+(?:APPROVED|CHANGES)\b[^\n|&]*/i.exec(String(text || "").replace(/["'`\\]/g, ""));
  return found ? found[0].trim().slice(0, CMD_MAX) : null;
}

/** One call appended; past twice KEEP lines the log is cut to its last KEEP through a temp file renamed over it; never throws */
function logCall(dir, { agent = null, from = null, agentId = null, cwd = null, cmd = null, verdict = null, run = null, cut = false, now = Date.now() } = {}) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, FILE);
    fs.appendFileSync(file, `${JSON.stringify({ at: new Date(now).toISOString(), agent, ...(from ? { from } : {}), ...(agentId ? { agentId } : {}), cwd, cmd, ...(verdict ? { verdict } : {}), ...(run ? { run } : {}), ...(cut ? { cut: true } : {}) })}\n`);
    const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
    if (lines.length <= 2 * KEEP) return;
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, `${lines.slice(-KEEP).join("\n")}\n`);
    try { fs.renameSync(temp, file); } finally { fs.rmSync(temp, { force: true }); }
  } catch { /* an unwritable state folder never blocks a command */ }
}

const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Filing titles are positional text, not story ids: the logged text is compared whole.
function matchesCall(cmd, args) {
  const clean = (text) => String(text).replace(/["'`\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 300);
  return (Array.isArray(cmd) ? cmd : cmd.split(" ; ")).some((part) => clean(part) === clean(`story ${args.join(" ")}`));
}

/**
 * Does one call of a logged line (a list: "story fact <id> <kind> …", "story set <id> …") hold the
 * CLI's own command, id and kind by position, and its flags as words? args: [command, id, kind?, …]
 */
function matches(cmd, args) {
  const parts = partsOf(cmd);
  if (!parts.length || !args.length) return false;
  if (["add", "idea", "main"].includes(args[0])) return matchesCall(cmd, args);
  if (["clone-set", "clone-unset"].includes(args[0])) { // distinct from story set's positional matching below
    const clean = (text) => text.replace(/["'`\\]/g, "").trim().split(/\s+/).join(" ");
    return parts.some((part) => clean(part) === clean([args[0].slice(6), ...args.slice(1)].join(" ")));
  }
  if (args[0] === "low" || args[0] === "notes") { // #1151: the same id and answer (or picks) in the same words; a redirect may follow
    const clean = (text) => `${String(text).replace(/["'`\\]/g, "").replace(/\s+/g, " ").trim()} `;
    return parts.some((part) => clean(part).startsWith(clean(`story ${args.join(" ")}`)));
  }
  if (args[0] === "codex" && args[1] === "review") return parts.some((part) => part.trim().split(/\s+/).join(" ") === args.join(" "));
  if (args[0] === "lanes" || args[0] === "audit") return parts.some((part) => part.trim().split(/\s+/).join(" ") === args.join(" ")); // #1142: the harness logs it, so the main conversation has its own line
  if (args[0] === "work" || args[0] === "merge") return parts.some((part) => part.trim().split(/\s+/).join(" ") === args.join(" ")); // the same words (#901; merge #934)
  if (args[0] === "switch" || args[0] === "profile") { // #756: the whole verb, same words in any order: a hidden call (a script, node -e) matches none
    const words = (text) => String(text).replace(/["'`\\]/g, "").trim().split(/\s+/).sort().join(" ");
    return parts.some((part) => words(part) === words(args.join(" ")));
  }
  if (args[0] === "traps") return parts.some((part) => /^traps\s+flush\b/.test(part.trim())); // the traps CLI: ["traps", "flush"]
  const flags = args.slice(2).map(String).filter((one) => /^--[\w-]+$/.test(one) && !/^--(data|by)$/.test(one));
  return parts.some((part) => {
    if (args[0] === "log") { // whole words, so flag-like words in the text count too
      const head = /^story\s+log\s+#?(\S+)\s+(.+)$/i.exec(part.trim());
      return head?.[1] === String(args[1]).replace(/^#/, "") && cleaned(head[2]) === cleaned(args.slice(2).join(" "));
    }
    if (args[0] === "batch" || args[0] === "card" && args[1] === "brief") {
      const head = /^story\s+(batch\s+(?:set|add|remove|order|done|clear)|card\s+brief)(?:\s+#?(\S+))?/.exec(part.trim());
      return head?.[1].replace(/\s+/g, " ") === `${args[0]} ${args[1]}` && (head[2] ?? "") === String(args[2] ?? "").replace(/^#/, "").split(/\s+/)[0]
        && flags.every((flag) => new RegExp(`(^|\\s)${escape(flag)}(?![\\w-])`).test(part));
    }
    if (args[0] === "triage" && ["pack", "check", "apply", "undo"].includes(args[1]) || args[0] === "sweep" && args[1] === "apply") {
      // Compound verbs have a file instead of an id; paths may have spaces. Match that whole path, then the flags.
      const clean = (word) => String(word).replace(/["'`\\]/g, "").replace(/\s+/g, " ");
      const head = `story ${args[0]} ${args[1]}${args[2] && !args[2].startsWith("--") ? ` ${clean(args[2])}` : ""}`;
      return new RegExp(`^${escape(head)}(?:\\s|$)`).test(clean(part.trim())) && flags.every((flag) => new RegExp(`(^|\\s)${escape(flag)}(?![\\w-])`).test(part));
    }
    if (args[0] === "track") { // like set: the verb, then its words and flags
      const clean = (word) => String(word).replace(/["'`\\]/g, "").replace(/\s+/g, " ");
      return /^story\s+track\s+(\S+)/.exec(part.trim())?.[1] === args[1] && args.slice(2).every((word) => clean(part).includes(clean(word)));
    }
    const words = cleaned(part).split(" "), bare = (word) => String(word ?? "").replace(/^#/, "");
    if (words[0] !== "story" || words[1] !== args[0] || !Object.hasOwn(VERBS, args[0])) return false;
    for (let at = 1; at <= VERBS[args[0]]; at++) if (bare(words[at + 1]) !== bare(args[at])) return false;
    return flags.every((flag) => new RegExp(`(^|\\s)${escape(flag)}(?![\\w-])`).test(part));
  });
}

/** The claim file of a logged verdict call (written by `verdictCaller`): that call is explained, it is no unmatched agent line */
const claimOf = (dir, call) => path.join(dir, "verdict-claims", Date.parse(call.at) + "-" + String(call.agentId || "main").replace(/[^\w.-]/g, "_"));
const agentOf = (call) => (typeof call?.agent === "string" && call.agent ? call.agent : null);

const verbOf = (part) => /^(?:story\s+)?(batch\s+\w+|card\s+brief|[\w-]+)/i.exec(String(part).trim())?.[1].toLowerCase().replace(/\s+/g, " ");
const cleaned = (text) => String(text).replace(/["'`\\]/g, "").replace(/\s+/g, " ").trim();
const TIER_VERBS = ["lanes", "card brief", "set"]; // never an owner verb (work, switch, profile, clone-*) and never a call with --force
/** #1142 verb tier: a main line the hook itself marked cut (cut: true, never read from the call's own args) of the call's verb opens it, when no agent ran that verb */
function verbTier(calls, args) {
  const verb = ["batch", "card"].includes(args[0]) ? `${args[0]} ${args[1]}` : args[0];
  const parts = (call) => partsOf(call.cmd).filter((part) => verbOf(part) === verb);
  if (!(TIER_VERBS.includes(verb) || verb.startsWith("batch ")) || args.includes("--force")) return false;
  if (calls.some((call) => agentOf(call) && parts(call).length)) return false; // an agent ran this verb in the window: the refusal stays
  const text = cleaned(args.join(" "));
  return calls.some((call) => !agentOf(call) && call.cut === true && parts(call).some((part) => text.startsWith(cleaned(part).replace(/^story /, ""))));
}

/**
 * #934: who asked for a `merge`: the latest logged call with exactly its words, in the whole kept log, since they are logged when
 * the shell command starts and the merge may start much later; an agent's in the same second wins. No such call: `--auto` is
 * nobody's, so it fails closed; undefined: the window rule decides. #1172: each call of the main conversation's line answers one run, held by an
 * exclusive claim file under <dir>/merge-claims that lives as long as the line is in the kept log; a used one refuses, `--auto` or not
 */
function mergeCaller(dir, logged, args) {
  const own = logged.filter((call) => matches(call.cmd, args)).sort((one, other) => Date.parse(one.at) - Date.parse(other.at));
  if (!own.length) return args.includes("--auto") ? UNKNOWN : undefined;
  const agent = agentOf(own.findLast((call) => agentOf(call) && Date.parse(own.at(-1).at) - Date.parse(call.at) <= 1000));
  return agent || claimMerge(dir, own.at(-1), args, Math.min(...logged.map((call) => Date.parse(call.at))));
}

/** A claim lives as long as its line is in the kept log: only claims of lines before the oldest kept one go (#1172, #1184) */
const dropClaims = (claims, oldest) => { for (const old of fs.readdirSync(claims)) if (parseInt(old, 10) < oldest) fs.rmSync(path.join(claims, old), { force: true }); };

/** null: this run holds the line's call; else why not. `oldest`: the earliest kept line's time (ms), claims of lines before it are dropped */
function claimMerge(dir, call, args, oldest) {
  const claims = path.join(dir, "merge-claims"), auto = args.includes("--auto");
  // one claim per line and call: a chain of two merges on one line is two runs
  const words = require("node:crypto").createHash("sha256").update(args.join(" ")).digest("hex").slice(0, 12);
  const file = path.join(claims, `${path.basename(claimOf(dir, call))}-${words}`);
  if (claimed.has(file)) return null;
  try {
    fs.mkdirSync(claims, { recursive: true });
    dropClaims(claims, oldest);
    fs.writeFileSync(file, "", { flag: "wx" });
  } catch (error) {
    if (error.code === "EEXIST" && fs.existsSync(file)) return ANSWERED;
    return auto ? UNKNOWN : null; // no claim can be written: --auto fails closed
  }
  claimed.add(file);
  return null;
}

/** The agent behind this CLI call (its name), or null: the main conversation, a terminal, or no log; see the header */
function callerAgent(dir, before = Date.now(), args = [], window = WINDOW_MS, terminal = false, info = {}) { // info.lost: no line holds these words, the agent is only near (#1172)
  if (terminal && process.stdin.isTTY && process.stdout.isTTY && !process.env.TRICKSTER_AGENT) return null; // #998: the owner's own terminal, read here only (the verbs pass true); a mark wins
  if (["switch", "profile", "clone-set", "clone-unset"].includes(args[0])) window = WINDOW_MS; // #756: an owner verb never has the endless window
  try {
    const calls = [], logged = [];
    for (const line of fs.readFileSync(path.join(dir, FILE), "utf8").split("\n").filter(Boolean)) {
      let call;
      try { call = JSON.parse(line); } catch { continue; }
      const at = Date.parse(call?.at);
      if (at <= before) logged.push(call);
      if (at <= before && at >= before - window) calls.push(call);
    }
    const merged = args[0] === "merge" && process.env.CLAUDECODE ? mergeCaller(dir, logged, args) : undefined; // outside Claude Code: the owner's shell
    if (merged !== undefined) return merged;
    const own = calls.findLast((call) => matches(call.cmd, args));
    if (own) { // #1142: an agent's matching line in the same second as the main one: nothing tells the two apart, both are refused
      const twin = agentOf(own) ? null : calls.find((call) => agentOf(call) && matches(call.cmd, args) && Math.abs(Date.parse(call.at) - Date.parse(own.at)) <= 1000);
      return agentOf(own) || agentOf(twin);
    }
    if (verbTier(calls, args)) return null;
    if (["work", "merge", "switch", "clone-set", "clone-unset"].includes(args[0]) && !process.env.CLAUDECODE) return null; // #901: a plain terminal is the owner; inside Claude Code unmatched calls fall to the window rule
    const near = agentOf(calls.findLast((call) => agentOf(call) && !(typeof call.verdict === "string" && fs.existsSync(claimOf(dir, call)))));
    info.lost = Boolean(near);
    return near;
  } catch { return args[0] === "merge" && args.includes("--auto") && process.env.CLAUDECODE ? UNKNOWN : null; } // no log: nobody, but a merge --auto fails closed
}

/**
 * The latest logged call in the window whose verdict text holds this word and sha -> { agent, agentId } (agent null: the main
 * conversation), or null when none matches. Each logged call is claimed once (an exclusive claim file under <dir>/verdict-claims),
 * so two reviewers typing the same verdict at the same sha at once get one call each, never the same one. `as` (#1172): only a
 * line holding `--as <role>` counts, and when the newest unclaimed one is not that role's agent the run is refused.
 */
function verdictCaller(dir, before, word, sha, as = null, window = WINDOW_MS) {
  try {
    const own = new RegExp("^trickster\\S*\\s+verdict\\s+" + escape(String(word)) + "\\b.*" + escape(String(sha)), "i");
    const claims = path.join(dir, "verdict-claims");
    fs.mkdirSync(claims, { recursive: true });
    // R4 (#1123): a line stays as long as its agent runs (an agents-active entry with its id), not only for the window
    let running = [];
    try { running = JSON.parse(fs.readFileSync(path.join(dir, "agents-active.json"), "utf8")).map((one) => one.agentId).filter(Boolean); } catch { /* no entries: the window alone */ }
    const lines = fs.readFileSync(path.join(dir, FILE), "utf8").split("\n").filter(Boolean);
    const kept = lines.map((line) => { try { return Date.parse(JSON.parse(line).at); } catch { return NaN; } }).filter(Number.isFinite);
    dropClaims(claims, Math.min(...kept));
    for (const line of lines.reverse()) {
      let call;
      try { call = JSON.parse(line); } catch { continue; }
      const at = Date.parse(call?.at);
      if (!(at <= before && (at >= before - window || running.includes(call.agentId)) && typeof call.verdict === "string" && own.test(call.verdict))) continue;
      if (as) {
        if (/\s--as\s+(\S+)/.exec(call.verdict)?.[1] !== as || fs.existsSync(claimOf(dir, call))) continue;
        if (String(agentOf(call)).replace(/^[\w.-]+:/, "") !== as) return null;
      }
      try { fs.writeFileSync(claimOf(dir, call), "", { flag: "wx" }); } catch { continue; } // taken by another run
      return { agent: agentOf(call), agentId: call.agentId || null, ...(call.from ? { from: call.from } : {}) };
    }
  } catch { return null; } // no log
  return null;
}

module.exports = { logCall, callerAgent, verdictText, verdictCaller, storyText, matches, FILE, KEEP, WINDOW_MS };
