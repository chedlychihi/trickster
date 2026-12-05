// The write log (docs/specs/story-truth-part0.md, 0a): the copies manifest also holds a baseline line after each tool
// write of stories.json: { at, wrote: sha256 of the bytes written, facts, cmd[, outside, copy] }; `story check` compares
// the list on disk with the newest one and prints one Needs-you line when they differ. It detects, never repairs.
// Re-exported by copies.js. Tests: test/story-outside-change.test.js, test/story-outside-writers.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const TAIL_BYTES = 64 * 1024;
const TAIL = "; look: trickster story restore; keep it: trickster story restore --seen";
const sha = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");
const dirOf = (stateDir) => path.join(stateDir, "backups", "list");
const manifestFile = (stateDir) => path.join(dirOf(stateDir), "manifest.jsonl");
const isLink = (one) => { try { return fs.lstatSync(one).isSymbolicLink(); } catch { return false; } };
const linked = (stateDir) => [path.join(stateDir, "backups"), dirOf(stateDir), manifestFile(stateDir)].some(isLink);
const factsIn = (factsFile) => { try { return fs.readFileSync(factsFile, "utf8").split("\n").filter((line) => line.trim()).length; } catch { return 0; } };
const listBytes = (stateDir) => { try { return fs.readFileSync(path.join(stateDir, "stories.json")); } catch { return null; } };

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
    return lines.map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
  } catch { return []; } finally { if (fd !== undefined) fs.closeSync(fd); }
}
const newest = (lines) => [...lines].reverse().find((one) => typeof one.wrote === "string") || null;

/** `cmd` of the running script: the first three argv words after its name (cut at 40), or its basename */
function cmdOfProcess(argv = process.argv) {
  const words = argv.slice(2).slice(0, 3).join(" ").slice(0, 40);
  return words || path.basename(argv[1] || "", path.extname(argv[1] || "")) || undefined;
}

/** One baseline line for the list and facts on disk now; none without a list, none through a link; never throws */
function baseline(stateDir, cmd = cmdOfProcess(), extra = {}) {
  try {
    const bytes = listBytes(stateDir);
    if (!bytes || linked(stateDir)) return;
    fs.mkdirSync(dirOf(stateDir), { recursive: true });
    fs.appendFileSync(manifestFile(stateDir), `${JSON.stringify({ at: new Date().toISOString(), wrote: sha(bytes), facts: factsIn(path.join(stateDir, "facts.jsonl")), ...(cmd ? { cmd } : {}), ...extra })}\n`);
  } catch { return false; } // the log never fails a write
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
      const facts = now < (last.facts ?? 0);
      if (list) return `state changed outside the tool: stories.json${facts ? ", facts.jsonl" : ""} (last tool write ${last.at}, ${last.cmd || "command unknown"})${TAIL}`;
      return facts ? `state changed outside the tool: facts.jsonl (${now} lines, ${last.facts} at the last tool write ${last.at})${TAIL}` : null;
    }, { timeoutMs: 2000 });
  } catch { return null; }
}
const outsideLine = (store) => { const text = outsideText(store); return text ? `Needs you: ${text}` : null; };

/** `--seen`: the list and facts as they are now become the baseline; a `seen` line records it */
function markSeen(stateDir) {
  const was = newest(tail(stateDir))?.wrote;
  baseline(stateDir, undefined, { seen: true, ...(was ? { was } : {}) });
}

module.exports = { baseline, differs, outsideLine, markSeen };
