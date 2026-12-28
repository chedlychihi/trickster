// `trickster story learn [--transcript <path>]`: the session's prompts as windows (the
// prompt, the 2 turns before it, the facts between), redacted and capped, written as JSON (the "pack") to
// <state>/tmp/learn-<hash>.json; only that path is printed. It files nothing; `--apply <labels.json>` (learn-apply.js) does, after the
// prompt-reader agent labelled the windows. Tests: test/*/watch-and-learn*.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { readFacts, appendFact, stamp } = require("./facts");
const { locate, readTurns } = require("../lib/transcript");
const { scanText } = require("../checks/secrets");
const { readAgentRuns } = require("../lib/agent-runs");

const HOUR = 3600e3;
const MAX_WINDOWS = 40;
const TURN_CHARS = 600;
const NOTICE = "Learn reads this session's prompts on this machine; off: learn.enabled false";

const tmpOf = (store) => path.join(store.dir, "tmp");
const learnedOf = (store) => readFacts(store.factsFile).facts.filter((fact) => fact.kind === "learned");
/** The session's start: the line's, else 12 h ago */
const sessionStart = (store) => Date.parse(store.read().line?.at) || store.now() - 12 * HOUR;
/** Text for the pack: [redacted] when the secret scan hits, else cut to 600 characters */
const safe = (text, max = TURN_CHARS) => (scanText("learn", text).length ? "[redacted]" : String(text).slice(0, max));
const sizeOf = (window) => window.prompt.length + window.turns.reduce((sum, turn) => sum + turn.text.length, 0)
  + window.facts.reduce((sum, fact) => sum + fact.text.length + fact.kind.length + fact.by.length, 0);

/** The pack files in <state>/tmp, newest first */
function packFiles(store) {
  const dir = tmpOf(store);
  let names = [];
  try { names = fs.readdirSync(dir).filter((name) => /^learn-.*\.json$/.test(name)); } catch { return []; } // no tmp yet
  return names.map((name) => { const file = path.join(dir, name); try { return { file, mtime: fs.statSync(file).mtimeMs }; } catch { return null; } })
    .filter(Boolean).sort((a, b) => b.mtime - a.mtime);
}

/** The windows of the turns after `after` (ms), with the facts between each window's first turn and its prompt */
function windowsOf(turns, facts, after) {
  const windows = [];
  turns.forEach((turn, at) => {
    if (!turn.prompt || (after && turn.at && turn.at <= after)) return;
    const prior = turns.slice(Math.max(0, at - 2), at);
    const from = prior[0]?.at ?? turn.at;
    const inside = from && turn.at ? facts.filter((fact) => fact.kind !== "learned" && fact.kind !== "learn-tried" && Date.parse(fact.ts) >= from && Date.parse(fact.ts) <= turn.at) : [];
    windows.push({
      prompt: safe(turn.text),
      turns: prior.map((one) => ({ role: one.role, text: safe(one.text) })),
      facts: inside.map((fact) => {
        const text = JSON.stringify(fact.data ?? {}).slice(0, 80);
        const one = { kind: String(fact.kind), story: fact.story ?? null, by: String(fact.by ?? ""), text };
        return scanText("learn", JSON.stringify(one)).length ? { ...one, by: "[redacted]", text: "[redacted]" } : one;
      }),
    });
  });
  return windows;
}

/** At most 40 windows (the longest prompts kept, in order), then the oldest dropped past the token cap */
function capped(windows, tokenCap) {
  let kept = windows;
  if (kept.length > MAX_WINDOWS) {
    const longest = new Set(kept.map((window, at) => ({ at, length: window.prompt.length })).sort((a, b) => b.length - a.length).slice(0, MAX_WINDOWS).map((one) => one.at));
    kept = kept.filter((_, at) => longest.has(at));
  }
  const skipped = windows.length - kept.length;
  let dropped = 0;
  while (kept.length && kept.reduce((sum, window) => sum + sizeOf(window), 0) > tokenCap * 4) { kept = kept.slice(1); dropped += 1; }
  return { kept, skipped, dropped };
}

/** #1186: the reports since `since` with no kept for-you line, by role (a run that "ended" wrote no report) */
function noLineOf(store, since) {
  const counts = {};
  for (const run of readAgentRuns(store.dir, store.now(), Infinity)) {
    if (!run.plain && run.outcome !== "ended" && Date.parse(run.at) >= since) counts[run.role] = (counts[run.role] || 0) + 1;
  }
  return counts;
}

function pack(rest, { store, env, out, err, cwd }) {
  const settings = store.config.learn;
  const option = (name) => { const at = rest.indexOf(name); return at < 0 ? undefined : rest[at + 1]; };
  const now = store.now();
  for (const { file, mtime } of packFiles(store)) if (now - mtime > 24 * HOUR) fs.rmSync(file, { force: true });
  // #1190: every run is the day's try, whatever its end; `learned` stays apply's, so no message is skipped
  appendFact(store.factsFile, stamp({ story: null, kind: "learn-tried", by: "learn" }), now);
  const learned = learnedOf(store);
  if (!learned.some((fact) => fact.data?.first === true)) err(NOTICE);
  const since = Math.min(sessionStart(store), now - 12 * HOUR);
  const file = locate({ flag: option("--transcript"), cwd, state: store.dir, since, env });
  if (!file) { out("Learn: no transcript found"); return 0; }
  const after = Math.max(0, ...learned.map((fact) => Date.parse(fact.ts) || 0));
  const { kept, skipped, dropped } = capped(windowsOf(readTurns(file), readFacts(store.factsFile).facts, after), settings.tokenCap);
  if (dropped) err(`Learn: dropped the ${dropped} oldest windows (learn.tokenCap ${settings.tokenCap})`);
  if (!kept.length) { out("Learn: nothing new"); return 0; }
  const windows = kept.map((window, at) => ({ window: at + 1, ...window }));
  const hash = crypto.createHash("sha256").update(JSON.stringify(windows)).digest("hex").slice(0, 16);
  const result = { pack: hash, windows, skipped: skipped + dropped, noLine: noLineOf(store, sessionStart(store)) };
  fs.mkdirSync(tmpOf(store), { recursive: true });
  const packFile = path.join(tmpOf(store), `learn-${hash}.json`);
  fs.writeFileSync(packFile, JSON.stringify(result, null, 1)); // line breaks: Read cuts a very long line
  out(packFile); // #1190: the path only, the prompt-reader reads the file itself
  err("then: trickster story learn --apply <answer file>");
  return 0;
}

function run(rest, context) {
  if (rest.includes("--messages")) return require("./learn-messages").run(rest, context); // counts only, also with learn off (#339)
  if (!context.store.config.learn.enabled) return 0;
  return rest.includes("--apply") ? require("./learn-apply").apply(rest, context) : pack(rest, context);
}

module.exports = { run, packFiles, learnedOf, sessionStart, NOTICE };
