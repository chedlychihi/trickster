// The write log (docs/specs/story-truth-part0.md, 0a): the copies manifest also holds a baseline line after each tool
// write of stories.json: { at, wrote: sha256 of the bytes written, facts, cmd[, outside, copy] }; `story check` compares
// the list on disk with the newest one and prints one Needs-you line when they differ. It detects, never repairs.
// Re-exported by copies.js. Tests: test/story-outside-change.test.js, test/story-outside-writers.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { readState, UnreadableStateError } = require("../lib/state-read");

const TAIL_BYTES = 64 * 1024;
const TAIL = "; look: trickster story restore; keep it: trickster story restore --seen";
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;
/** Manifest text is data: only a string, control characters stripped, cut at 60; anything else reads as absent */
const clean = (value) => (typeof value === "string" ? value.replace(CONTROL, "").slice(0, 60) : "");
const sha = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");
const dirOf = (stateDir) => path.join(stateDir, "backups", "list");
const manifestFile = (stateDir) => path.join(dirOf(stateDir), "manifest.jsonl");
const isLink = (one) => { try { return fs.lstatSync(one).isSymbolicLink(); } catch { return false; } };
const linked = (stateDir) => [path.join(stateDir, "backups"), dirOf(stateDir), manifestFile(stateDir)].some(isLink);
const factsIn = (factsFile) => readState(factsFile, "", { parse: (text) => text }).split("\n").filter((line) => line.trim()).length;
const listBytes = (stateDir) => readState(path.join(stateDir, "stories.json"), null, { encoding: null, parse: (bytes) => bytes });

/** The manifest's parsed lines from its last 64 KB (never the whole file), oldest first */
function tail(stateDir) {
  let fd;
  try {
    fd = fs.openSync(manifestFile(stateDir), "r");
    const size = fs.fstatSync(fd).size;
    const buffer = Buffer.alloc(Math.min(size, TAIL_BYTES));
    fs.readSync(fd, buffer, 0, buffer.length, size - buffer.length);
    const lines = buffer.toString("utf8").split("\n");
    if (size > buffer.length) lines.shift(); // the cut first line
    return lines.map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean); // best-effort manifest: a torn hint never changes authoritative state
  } catch { return []; } finally { if (fd !== undefined) fs.closeSync(fd); } // best-effort history: no baseline means no outside-change hint
}
const newest = (lines) => [...lines].reverse().find((one) => typeof one.wrote === "string") || null;

/** `cmd` of the running script: the first three argv words after its name (cut at 40), or its basename */
function cmdOfProcess(argv = process.argv) {
  const words = argv.slice(2).slice(0, 3).join(" ").replace(CONTROL, "").slice(0, 40);
  return words || path.basename(argv[1] || "", path.extname(argv[1] || "")) || undefined;
}

/** One baseline line for the list and facts on disk now; none without a list, none through a link; never throws */
function baseline(stateDir, cmd = cmdOfProcess(), extra = {}) {
  try {
    const bytes = listBytes(stateDir);
    if (!bytes || linked(stateDir)) return;
    fs.mkdirSync(dirOf(stateDir), { recursive: true });
    fs.appendFileSync(manifestFile(stateDir), `${JSON.stringify({ at: new Date().toISOString(), wrote: sha(bytes), facts: factsIn(path.join(stateDir, "facts.jsonl")), ...(cmd ? { cmd } : {}), ...extra })}\n`);
  } catch (error) { if (error instanceof UnreadableStateError) throw error; return false; } // a failed log write never fails the state write
}

/** True when the list on disk is not what the last tool write left (the caller holds the lock, before its own write) */
function differs(stateDir) {
  const last = newest(tail(stateDir));
  const bytes = listBytes(stateDir);
  return Boolean(last && bytes && !linked(stateDir) && sha(bytes) !== last.wrote);
}

/** The Needs-you text (without `Needs you: `) or null; the list's lock held for 2 s at most, busy: null */
function outsideText(store) {
  const { withLock } = require("../lib/artifacts");
  try {
    return withLock(store.file, () => {
      if (linked(store.dir)) return null;
      const lines = tail(store.dir);
      const last = newest(lines);
      const bytes = listBytes(store.dir);
      if (!last || !bytes) return null;
      const lastOutside = lines.map((one) => one.outside === true).lastIndexOf(true);
      const lastSeen = lines.map((one) => one.seen === true).lastIndexOf(true);
      const list = sha(bytes) !== last.wrote || lastOutside > lastSeen;
      const now = factsIn(store.factsFile);
      const was = typeof last.facts === "number" ? last.facts : 0;
      const facts = now < was;
      const at = clean(last.at);
      if (list) return `state changed outside the tool: stories.json${facts ? ", facts.jsonl" : ""} (last tool write ${at}, ${clean(last.cmd) || "command unknown"})${TAIL}`;
      return facts ? `state changed outside the tool: facts.jsonl (${now} lines, ${clean(String(was))} at the last tool write ${at})${TAIL}` : null;
    }, { timeoutMs: 2000 });
  } catch (error) { if (error instanceof UnreadableStateError) throw error; return null; } // a busy lock only delays the outside-change hint
}
const outsideLine = (store) => { const text = outsideText(store); return text ? `Needs you: ${text}` : null; };

/** `--seen`: the list and facts as they are now become the baseline; a `seen` line records it */
function markSeen(store) {
  const { withLock } = require("../lib/artifacts");
  try {
    return withLock(store.file, () => {
      const was = newest(tail(store.dir))?.wrote;
      baseline(store.dir, undefined, { seen: true, ...(was ? { was } : {}) });
      return {};
    });
  } catch (error) {
    if (/ is locked[: ]/.test(error.message)) return { error: error.message };
    throw error;
  }
}

module.exports = { baseline, differs, outsideLine, markSeen };
