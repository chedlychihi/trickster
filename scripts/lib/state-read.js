// Authoritative state is absent only on ENOENT. An unreadable file stays in place for its owner to repair.
const fs = require("node:fs");

class UnreadableStateError extends Error {
  constructor(file, cause, message = `${file} could not be read: ${cause.message}; fix or delete it`) {
    super(message, { cause });
    this.name = "UnreadableStateError";
    this.file = file;
  }
}

function readState(file, fallback = null, { parse = JSON.parse, encoding = "utf8" } = {}) {
  let text;
  try { text = fs.readFileSync(file, encoding); } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw new UnreadableStateError(file, error);
  }
  try { return parse(typeof text === "string" ? text.replace(/^\uFEFF/, "") : text); } catch (error) {
    throw new UnreadableStateError(file, error);
  }
}

module.exports = { UnreadableStateError, readState };
