// Refusals live at the command boundary: one diagnostic per invocation, after the decision to write nothing.
const { UnreadableStateError } = require("../lib/state-read");
const { saveCause } = require("../lib/causes");
const { trustDir } = require("../lib/main-checkout");

/** A failed diagnostic changes neither the refusal nor its output. */
function reportStateError(error, { root = process.cwd(), command = "story", err = console.error, message = error.message } = {}) {
  err(message);
  try {
    const saved = saveCause(trustDir(root), { command, reason: message, output: message }, { err: () => {} });
    if (saved) err(saved.line);
  } catch { return 1; } // saving a diagnostic cannot change the refusal
  return 1;
}

/** Catch both ordinary story commands and asynchronous commands such as watch. */
function withStateErrors(run, context) {
  const refuse = (error) => {
    if (!(error instanceof UnreadableStateError)) throw error;
    return reportStateError(error, context);
  };
  try {
    const result = run();
    return result?.then ? result.catch(refuse) : result;
  } catch (error) { return refuse(error); }
}

module.exports = { reportStateError, withStateErrors };
