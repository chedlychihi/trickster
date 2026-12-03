// Saved causes are best effort, after the decision. Hooks use only filesystem reads to locate the shared trust folder.
const fs = require("node:fs");
const path = require("node:path");
const { scrub } = require("../checks/secrets");
const { failing } = require("./failing-tests");
const { withLock } = require("./artifacts");

const HOUR = 3600000, LIMIT = 64 * 1024;
const plain = (text, max = 500) => scrub(text).replace(/\s+/g, " ").trim().slice(0, max);
const tail = (text) => {
  const bytes = Buffer.from(text);
  let start = Math.max(0, bytes.length - LIMIT);
  while (start < bytes.length && (bytes[start] & 0xc0) === 0x80) start += 1;
  return bytes.subarray(start).toString("utf8");
};
const files = (dir) => fs.readdirSync(dir).filter((name) => /^\d+-[\w-]+\.json$/.test(name));
const read = (file) => {
  try { return fs.lstatSync(file).isFile() ? JSON.parse(fs.readFileSync(file, "utf8")) : null; } catch { return null; }
};

/** { file, line } or null; no failure, including a failed diagnostic, can change the caller's decision. */
function saveCause(trust, entry, { now = Date.now(), err = console.error } = {}) {
  let log, file;
  let warned = false;
  const warn = () => {
    if (warned) return;
    warned = true;
    try { err("cause: could not save the cause record"); } catch { return; }
  };
  try {
    if (!trust) return null;
    const dir = path.join(trust, "causes");
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.lstatSync(dir).isDirectory()) throw new Error("not a cause directory");
    // Older writers left an empty, ownerless directory. Reap only an abandoned one; new locks track their holder.
    const lock = path.join(trust, "causes.lock");
    try {
      const stat = fs.lstatSync(lock);
      if (stat.isDirectory() && Date.now() - stat.mtimeMs > 10000) fs.rmdirSync(lock);
    } catch (error) { if (error.code !== "ENOENT") throw error; }
    // Serialize the rolling-hour count and write, using the shared dead-holder recovery.
    return withLock(dir, () => {
      if (files(dir).filter((name) => {
        const at = Number(name.split("-", 1)[0]); // our id's timestamp is the record's at, without reading hundreds of records
        return at > now - HOUR; // a queued writer must also count records timestamped after its own call began
      }).length >= 500) return null;
      const id = `${now}-${globalThis.crypto.randomUUID()}`;
      file = path.join(dir, `${id}.json`); log = path.join(dir, `${id}.log`);
      const output = scrub(entry.output);
      const record = { at: new Date(now).toISOString(), command: plain(entry.command, 80), story: Number(entry.story) || null,
        pr: Number(entry.pr) || null, head: plain(entry.head, 80) || null, reason: plain(entry.reason) || "workflow refused",
        failing: (entry.failing || failing(output)).slice(0, 10).map((name) => plain(name, 300)), output: `${id}.log` };
      fs.writeFileSync(log, tail(output), { flag: "wx", mode: 0o600 });
      fs.writeFileSync(file, `${JSON.stringify(record)}\n`, { flag: "wx", mode: 0o600 });
      return { file, line: `cause: ${record.reason} (${scrub(file).replace(/[\r\n\t]/g, "")})` };
    }, { timeoutMs: 2000, everyMs: 10 });
  } catch {
    for (const target of [file, log].filter(Boolean)) { try { fs.unlinkSync(target); } catch { continue; } }
    warn();
    return null;
  }
}

/** Expire only regular record/log pairs inside causes/, never a path supplied by a record. */
function pruneCauses(trust, { now = Date.now(), retentionDays = 30 } = {}) {
  try {
    if (!trust || !Number.isFinite(retentionDays) || retentionDays < 0) return;
    const dir = path.join(trust, "causes");
    if (!fs.lstatSync(dir).isDirectory()) return;
    for (const name of files(dir)) {
      const at = Date.parse(read(path.join(dir, name))?.at);
      if (!Number.isFinite(at) || now - at <= retentionDays * 24 * HOUR) continue;
      for (const part of [name.replace(/\.json$/, ".log"), name]) {
        try { const file = path.join(dir, part); if (fs.lstatSync(file).isFile()) fs.unlinkSync(file); } catch { continue; }
      }
    }
  } catch { return; } // session start is never blocked
}

/** .git directory or gitdir/commondir files, including a linked worktree; no git process in a refusing hook. */
function causeTrust(root) {
  try {
    for (let dir = path.resolve(root); ; dir = path.dirname(dir)) {
      const dot = path.join(dir, ".git");
      if (fs.existsSync(dot)) {
        const git = fs.statSync(dot).isDirectory() ? dot : path.resolve(dir, /^gitdir:\s*(.+)$/mi.exec(fs.readFileSync(dot, "utf8"))[1].trim());
        const common = path.join(git, "commondir");
        return path.join(fs.existsSync(common) ? path.resolve(git, fs.readFileSync(common, "utf8").trim()) : git, "trickster");
      }
      if (path.dirname(dir) === dir) return null;
    }
  } catch { return null; }
}

/** Hooks keep their refusal bytes. The CLI prints the cause after its own bookkeeping, through a separate pipe. */
function hookCause(input, command, reason, extra = {}) {
  try {
    const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
    const saved = saveCause(causeTrust(root), { command, reason, output: reason, ...extra });
    if (saved && process.env.TRICKSTER_CAUSE_FD === "3") fs.writeSync(3, `${saved.line}\n`);
    return saved;
  } catch { return null; }
}

/** Capture displayed output plus lane logs; only the outer command records (ship's embedded check stays silent). */
async function withCause(root, entry, run, { err = console.error } = {}) {
  const streams = [process.stdout, process.stderr], writes = streams.map((stream) => stream.write);
  let output = "", errors = "", code = 1, failure;
  const add = (text) => { output += text; }; // scrub the complete text before keeping the tail, even across stream chunks
  streams.forEach((stream, index) => {
    stream.write = function (chunk, ...args) {
      const text = Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
      add(text); if (index) errors += text;
      return writes[index].call(this, chunk, ...args);
    };
  });
  try { code = await run(entry); }
  catch (error) { failure = error; err(`trickster: ${error.message}`); }
  finally {
    streams.forEach((stream, index) => { stream.write = writes[index]; });
    if (code) try {
      const text = `${output}\n${entry.output || ""}\n${failure?.output || ""}`;
      const saved = saveCause(causeTrust(root), { ...entry, reason: entry.reason || failure?.reason || failure?.message || errors.trim().split(/\r?\n/)[0] || `${entry.command} red`,
        failing: entry.failing || failure?.red?.tests, output: text }, { err });
      if (saved) err(saved.line);
    } catch { return code; } // the command's result is already settled
  }
  return code;
}

module.exports = { saveCause, pruneCauses, causeTrust, withCause, hookCause };
