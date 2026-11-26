const os = require("node:os");

/** The CPUs this process may use against the machine's (#86): a cap (a game booster's affinity) under half is named. */
function cpuCap({ usable = os.availableParallelism(), total = os.cpus().length } = {}) {
  return { usable, total, capped: usable < total / 2 };
}

const counts = (cap) => `${cap.usable} of ${cap.total} CPUs usable`;

/** The check's start line on a capped machine; "" otherwise. */
function capWarning(cap) {
  return cap.capped ? `warning: ${counts(cap)}: a CPU affinity cap (a game booster that optimizes this app?); tests run slower and lanes may time out` : "";
}

/** A lane's reason: a timeout on a capped machine names the cap; any other reason is kept. */
function capReason(reason, cap) {
  return reason === "timeout" && cap.capped ? `timeout (${counts(cap)}: a CPU affinity cap)` : reason;
}

module.exports = { cpuCap, capWarning, capReason };
