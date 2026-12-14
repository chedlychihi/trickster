// The live log of a check part (docs/specs/new-dashboard-data.md, Spec values 4 and 5; #947): the runner writes what a part prints to
// <state>/checks/<id>.<n>.log while it runs. Only ever appended, so a reader's place stays right. Whole lines only, each through the secret
// scrub first; a private key from its first to its last line (at most 100 lines) is one line "key removed"; a line without an end is
// written after 16 KB, held back by its last 200 characters and never cut inside a word of up to 200; at most 2 MB, then one line
// "stopped at 2 MB" and nothing more. A log that cannot be written is dropped silently: it never fails the check.
// Tests: test/journeys/dashboard-check-log.test.js.
const fs = require("node:fs");
const { scrub, RULES } = require("../checks/secrets");

const MAX_BYTES = 2 * 1024 * 1024;
const OPEN_MAX = 16 * 1024; // a line without an end is written after this many characters
const HOLD = 200; // the last characters of such a piece stay for the next one; a secret is never longer
const KEY_LINES = 100;
const BEGIN = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/;
const END = /-----END (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/;
// the token shapes of the scrub (checks/secrets.js RULES) without their word edges: a token glued to other letters is a secret too
const SHAPES = RULES.filter(([name]) => name.endsWith("-token") || name.endsWith("-key") && name !== "private-key").map(([, pattern]) => new RegExp(pattern.source.replace(/\\b/g, ""), "g"));

const blank = (char) => char === " " || char === "\t";

function createLogWriter(file, { env = process.env } = {}) {
  let fd = null, failed = false, stopped = false, written = 0, pending = "", key = 0, context = "", dropping = false;
  const clean = (text) => SHAPES.reduce((one, pattern) => one.replace(pattern, "[redacted]"), scrub(text, env));
  const put = (text) => {
    if (failed || stopped || !text) return;
    try {
      const over = written + Buffer.byteLength(text) > MAX_BYTES;
      const out = over ? "stopped at 2 MB\n" : text;
      fd ??= fs.openSync(file, "a");
      fs.writeSync(fd, out);
      written += Buffer.byteLength(out);
      if (over) stopped = true;
    } catch { failed = true; }
  };
  // a piece of an open line, scrubbed with the last 200 characters before it; a change in that context means a secret across the cut
  const piece = (text) => {
    if (!context) return clean(text);
    const before = clean(context), both = clean(context + text);
    return both.startsWith(before) ? both.slice(before.length) : "[redacted]";
  };
  const line = (text) => {
    if (key) { key += 1; if (END.test(text) || key >= KEY_LINES) key = 0; return; }
    if (BEGIN.test(text)) { put("key removed\n"); key = END.test(text) ? 0 : 1; return; }
    put(`${piece(text)}\n`);
    context = "";
  };
  // the start of a secret in the open line, when its word runs on past the end of what is held: that word is dropped as it arrives
  const secretStart = () => Math.min(...SHAPES.map((pattern) => { pattern.lastIndex = 0; return pattern.exec(pending)?.index ?? Infinity; }));
  const open = () => {
    for (let cut; pending.length >= OPEN_MAX; ) {
      const start = secretStart();
      if (start !== Infinity && !/\s/.test(pending.slice(start))) { // a long token goes on: written up to it, then its rest dropped until the word ends
        if (!key) put(`${piece(pending.slice(0, start))}[redacted, rest of word dropped]`);
        pending = ""; context = ""; dropping = true;
        return;
      }
      cut = pending.length - HOLD;
      if (!blank(pending[cut - 1]) && !blank(pending[cut])) { // not inside a word of up to 200 characters
        const start = Math.max(pending.lastIndexOf(" ", cut - 1), pending.lastIndexOf("\t", cut - 1)) + 1;
        if (start > 0 && cut - start <= HOLD) cut = start;
      }
      const text = pending.slice(0, cut);
      if (!key) put(piece(text));
      context = `${context}${text}`.slice(-HOLD);
      pending = pending.slice(cut);
    }
  };
  return {
    /** Takes what the part printed; whole lines are written, the rest waits */
    write(chunk) {
      if (dropping) { const at = chunk.search(/\s/); if (at < 0) return; dropping = false; chunk = chunk.slice(at); }
      pending += chunk;
      for (let at; (at = pending.indexOf("\n")) >= 0; ) { const text = pending.slice(0, at).replace(/\r$/, ""); pending = pending.slice(at + 1); line(text); }
      open();
    },
    /** The part ended: what is left is a last line */
    end() {
      if (pending) line(pending);
      pending = "";
      if (fd !== null) try { fs.closeSync(fd); } catch { failed = true; }
      fd = null;
    },
  };
}

module.exports = { createLogWriter, MAX_BYTES };
