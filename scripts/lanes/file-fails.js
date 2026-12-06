// node:test's failed files and their own output. The destination is private to one lane (slowest.js).
const fs = require("node:fs");
const { relativeFile } = require("./slowest");
const READ_LIMIT = 4 * 1024 * 1024, WRITE_LIMIT = 8 * 1024 * 1024, OUTPUT_KEEP = 16 * 1024;

async function* fileFails(source) {
  let written = 0;
  for await (const { type, data } of source) {
    if (written >= WRITE_LIMIT) continue; // keep draining the source, write no more
    if (!data.file || !["test:fail", "test:stdout", "test:stderr"].includes(type)) continue;
    const error = data.details?.error;
    const message = type === "test:fail"
      ? [...new Set([error?.message, error?.stack, error?.cause?.stack].filter(Boolean))].join("\n").slice(0, 2000)
      : data.message;
    const out = `${JSON.stringify({ type, file: data.file, name: data.name, message })}\n`;
    written += Buffer.byteLength(out);
    yield out;
  }
}

/** Read whole JSON lines from at most the last 4 MB, before readTimes removes the shared temp folder. */
function readFails({ failsFile }, root) {
  let fd, text;
  try {
    if (!fs.lstatSync(failsFile).isFile()) return []; // a link is never followed
    fd = fs.openSync(failsFile, "r");
    const size = fs.fstatSync(fd).size, start = Math.max(0, size - READ_LIMIT);
    const bytes = Buffer.alloc(Math.min(size, READ_LIMIT));
    text = bytes.subarray(0, fs.readSync(fd, bytes, 0, bytes.length, start)).toString("utf8");
    if (start) text = text.slice(text.indexOf("\n") + 1); // the first line may have been cut
  } catch { return []; }
  finally { if (fd !== undefined) fs.closeSync(fd); }
  const files = new Map(), lines = text.split(/\r?\n/);
  lines.pop(); // a killed reporter can leave a partial last line
  for (const line of lines) {
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    if (!event || typeof event.file !== "string" || !["test:fail", "test:stdout", "test:stderr"].includes(event.type)) continue;
    const file = relativeFile(root, event.file);
    if (!files.has(file)) files.set(file, { file, tests: [], output: "" });
    const one = files.get(file);
    if (event.type === "test:fail") one.tests.push({ name: String(event.name || event.file), error: String(event.message || "") });
    else one.output = (one.output + String(event.message || "")).slice(-OUTPUT_KEEP);
  }
  return [...files.values()].filter((one) => one.tests.length);
}

module.exports = fileFails;
module.exports.readFails = readFails;
